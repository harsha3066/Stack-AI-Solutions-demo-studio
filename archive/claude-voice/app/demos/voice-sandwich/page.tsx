"use client";

// Claude Voice Agent, the "sandwich" model:
//   1. Ears   AssemblyAI real-time speech-to-text (streams the mic, detects the end of each turn)
//   2. Brain  Claude Haiku 5.5 with our knowledge base (streams the reply)
//   3. Mouth  text-to-speech (server voice if configured, else the browser's best voice), sentence by sentence
// Each layer is a separate, swappable service; the page shows how long each one took per turn.

import { useCallback, useEffect, useRef, useState } from "react";
import { DemoShell, ScenarioPicker, useStatus } from "@/components/DemoShell";
import { PoweredBy, StackAvatar } from "@/components/Logo";
import { assemblySupports, useAssemblyStream } from "@/components/useAssemblyStream";
import { useSpeech } from "@/components/useSpeech";
import { VoiceEngines } from "@/components/VoiceEngines";
import { VoiceOrb, type VoiceState } from "@/components/VoiceOrb";
import { postJson } from "@/lib/client";
import { LANGUAGES, getScenario, keytermsFor, scenariosFor } from "@/lib/scenarios";

const SCENARIOS = scenariosFor("voice");

type Metrics = { finalizeMs?: number; firstTextMs?: number; firstAudioMs?: number; totalMs?: number; tokensOut?: number; cacheRead?: number };
type Turn = { role: "user" | "assistant"; content: string; metrics?: Metrics; interrupted?: boolean };

const sec = (ms?: number) => (ms === undefined ? "–" : `${(ms / 1000).toFixed(2)}s`);

/** Pulls complete sentences off the front of a growing buffer (keeps very short fragments together). */
function takeSentences(buffer: string): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  let rest = buffer;
  for (;;) {
    const m = rest.match(/^([\s\S]*?[.!?।])(\s+)/);
    if (!m || m[1].trim().length < 2) break;
    if (m[1].trim().length < 18 && rest.length - m[0].length < 40) break; // wait for a bit more text
    sentences.push(m[1].trim());
    rest = rest.slice(m[0].length);
  }
  return { sentences, rest };
}

export default function SandwichVoiceAgent() {
  const status = useStatus();
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const [language, setLanguage] = useState("en-IN");
  const [bargeIn, setBargeIn] = useState(false);
  const scenario = getScenario(scenarioId)!;
  const speech = useSpeech(language, scenario.voice ?? "female");

  const [phase, setPhase] = useState<VoiceState | "connecting">("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [partial, setPartial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<Metrics | null>(null);
  const [ignored, setIgnored] = useState<{ text: string; reason: string } | null>(null);

  const turnsRef = useRef<Turn[]>([]);
  const activeRef = useRef(false);
  const genRef = useRef(0); // bumping it cancels the reply in progress
  const busyRef = useRef(false); // agent thinking or speaking
  const audioStartedRef = useRef(false); // the agent has started speaking the current reply
  const abortRef = useRef<AbortController | null>(null);
  const lastPartialAt = useRef(0);
  const bargeRef = useRef(bargeIn);
  useEffect(() => {
    bargeRef.current = bargeIn;
  }, [bargeIn]);

  const useAssembly = assemblySupports(language) && !!status?.sandwich?.assemblyai;
  const ready = !!status?.sandwich?.claude;

  const pushTurn = useCallback((t: Turn) => {
    turnsRef.current = [...turnsRef.current, t];
    setTurns(turnsRef.current);
  }, []);

  // Assigned below; the AssemblyAI callbacks call into it.
  const respondRef = useRef<(text: string, endedAt: number) => Promise<void>>(async () => {});
  const interruptRef = useRef<() => void>(() => {});

  const stt = useAssemblyStream({
    onPartial: (text, bargeOk) => {
      setPartial(text);
      if (text) lastPartialAt.current = performance.now();
      // Barge-in: the client talks over the agent (loud and clear enough, not background chatter).
      if (text && busyRef.current && audioStartedRef.current && bargeRef.current && bargeOk) interruptRef.current();
    },
    onIgnored: (text, decision) => {
      setIgnored({ text, reason: decision.reason ?? "background" });
    },
    onFinal: (text, endedAt) => {
      if (!activeRef.current) return;
      // Still thinking (nothing spoken yet) and the caller keeps talking: it's one turn split by a pause.
      // Merge it with the previous words and ask Claude again with the full sentence.
      if (busyRef.current && !audioStartedRef.current) {
        const prev = turnsRef.current.at(-1);
        if (prev?.role === "user") {
          turnsRef.current = turnsRef.current.slice(0, -1);
          setTurns(turnsRef.current);
          void respondRef.current(`${prev.content} ${text}`, endedAt);
          return;
        }
      }
      if (busyRef.current && !bargeRef.current) return; // agent is talking; mic is muted anyway
      void respondRef.current(text, endedAt);
    },
  });

  /** Stops the agent mid-reply (speech and the Claude request). */
  const interrupt = useCallback(() => {
    genRef.current++;
    abortRef.current?.abort();
    speech.stopSpeaking();
    busyRef.current = false;
    stt.setMuted(false);
    if (activeRef.current) setPhase("listening");
  }, [speech, stt]);
  useEffect(() => {
    interruptRef.current = interrupt;
  }, [interrupt]);

  /** Caller finished a turn: ask Claude (streaming) and speak each sentence as soon as it's complete. */
  const respond = useCallback(
    async (text: string, endedAt: number) => {
      if (busyRef.current) interrupt();
      const gen = ++genRef.current;
      busyRef.current = true;
      audioStartedRef.current = false;
      setPartial("");
      setError(null);
      pushTurn({ role: "user", content: text });
      setPhase("thinking");

      const metrics: Metrics = { finalizeMs: lastPartialAt.current ? Math.max(0, endedAt - lastPartialAt.current) : undefined };
      const t0 = performance.now();
      const controller = new AbortController();
      abortRef.current = controller;
      let reply = "";
      let buffer = "";
      let speakChain = Promise.resolve();
      const say = (sentence: string) => {
        speakChain = speakChain.then(async () => {
          if (gen !== genRef.current) return;
          metrics.firstAudioMs ??= performance.now() - t0;
          audioStartedRef.current = true;
          stt.setMuted(!bargeRef.current); // mute the mic only while the agent talks (unless barge-in)
          setPhase("speaking");
          await speech.speak(sentence);
        });
      };

      try {
        const res = await fetch("/api/voice-llm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scenarioId, language, messages: turnsRef.current.map(({ role, content }) => ({ role, content })) }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || `Claude request failed (${res.status})`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let pending = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          pending += decoder.decode(value, { stream: true });
          const lines = pending.split("\n");
          pending = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            const ev = JSON.parse(line);
            if (ev.type === "text") {
              metrics.firstTextMs ??= performance.now() - t0;
              reply += ev.text;
              buffer += ev.text;
              const { sentences, rest } = takeSentences(buffer);
              buffer = rest;
              sentences.forEach(say);
            } else if (ev.type === "done") {
              metrics.tokensOut = ev.usage?.output;
              metrics.cacheRead = ev.usage?.cacheRead;
            } else if (ev.type === "error") {
              throw new Error(ev.message);
            }
          }
        }
        if (buffer.trim()) say(buffer.trim());
        await speakChain;
      } catch (err) {
        if ((err as Error).name !== "AbortError" && gen === genRef.current) setError((err as Error).message);
      }

      const interrupted = gen !== genRef.current;
      metrics.totalMs = performance.now() - t0;
      // A reply cancelled before any of it was spoken is dropped (the caller was still talking).
      if (reply.trim() && (!interrupted || metrics.firstAudioMs !== undefined)) {
        pushTurn({ role: "assistant", content: reply.trim(), metrics, interrupted });
      }
      if (!interrupted) {
        setLast(metrics);
        busyRef.current = false;
        stt.setMuted(false);
        if (activeRef.current) setPhase("listening");
      }
    },
    [interrupt, language, pushTurn, scenarioId, speech, stt],
  );
  useEffect(() => {
    respondRef.current = respond;
  }, [respond]);

  /** Telugu / Tamil: AssemblyAI doesn't stream these yet, so turns are recorded and transcribed by Groq Whisper. */
  const whisperLoop = useCallback(async () => {
    while (activeRef.current) {
      setPhase("listening");
      const text = await speech.listen().catch(() => "");
      if (!activeRef.current) break;
      if (text) await respond(text, performance.now());
    }
  }, [respond, speech]);

  async function start() {
    if (!ready) return setError("Claude isn't connected yet. Add ANTHROPIC_API_KEY to .env.local and restart the dev server.");
    setError(null);
    activeRef.current = true;
    setPhase("connecting");
    if (useAssembly) {
      const listening = await stt.start(language, keytermsFor(scenario));
      if (!listening || !activeRef.current) {
        activeRef.current = false;
        setPhase("idle"); // the error (e.g. microphone blocked) is shown under the orb
        return;
      }
    }
    // Greeting in the chosen language, spoken while the mic is muted.
    if (!turnsRef.current.length) {
      const greeting = await postJson<{ greeting: string }>("/api/greeting", { scenarioId, language })
        .then((r) => r.greeting)
        .catch(() => scenario.greeting);
      if (!activeRef.current) return;
      pushTurn({ role: "assistant", content: greeting });
      busyRef.current = true;
      stt.setMuted(true);
      setPhase("speaking");
      await speech.speak(greeting);
      busyRef.current = false;
      stt.setMuted(false);
    }
    if (!activeRef.current) return;
    setPhase("listening");
    if (!useAssembly) void whisperLoop();
  }

  function stop() {
    activeRef.current = false;
    interrupt();
    stt.stop();
    speech.stopAll();
    setPartial("");
    setPhase("idle");
  }

  function reset() {
    stop();
    setIgnored(null);
    turnsRef.current = [];
    setTurns([]);
    setLast(null);
    setError(null);
  }

  // Changing assistant or language starts over.
  function changeScenario(id: string) {
    reset();
    setScenarioId(id);
  }

  const running = phase !== "idle";
  const orbState: VoiceState = phase === "connecting" ? "thinking" : phase;
  const sttName = useAssembly ? "AssemblyAI Universal-Streaming" : "Groq Whisper";
  const voiceName = speech.engines.tts === "natural" ? `${speech.engines.ttsProvider} voice` : speech.engines.browserVoice ? "Browser voice" : "Text only";
  const errors = [error, stt.error].filter(Boolean) as string[];

  const stages = [
    { key: "listening", icon: "🎙", title: "Ears", name: sttName, stat: last ? `turn end ${sec(last.finalizeMs)}` : "" },
    { key: "thinking", icon: "🧠", title: "Brain", name: status?.sandwich?.model === "claude-haiku-5-5" ? "Claude Haiku 5.5" : (status?.sandwich?.model ?? "Claude"), stat: last ? `first words ${sec(last.firstTextMs)}` : "" },
    { key: "speaking", icon: "🔊", title: "Mouth", name: voiceName, stat: last ? `speaking at ${sec(last.firstAudioMs)}` : "" },
  ];

  return (
    <DemoShell
      title="Claude Voice Agent"
      subtitle="A sandwich-model voice agent: AssemblyAI listens, Claude Haiku thinks with our knowledge base, and a voice speaks the reply sentence by sentence. Pick an assistant and just talk."
    >
      <div className="grid flex-1 gap-6 lg:grid-cols-[300px_1fr_380px]">
        <aside className="space-y-4">
          <div className="card p-4">
            <h2 className="label">Assistant</h2>
            <ScenarioPicker scenarios={SCENARIOS} value={scenarioId} onChange={changeScenario} disabled={running} />
          </div>
          <div className="card space-y-3 p-4">
            <div>
              <label className="label" htmlFor="lang">
                Language
              </label>
              <select
                id="lang"
                value={language}
                disabled={running}
                onChange={(e) => {
                  reset();
                  setLanguage(e.target.value);
                }}
                className="input"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
              {!assemblySupports(language) && (
                <p className="mt-1.5 text-xs text-fg-faint">AssemblyAI doesn&apos;t stream this language yet, so Groq Whisper listens instead.</p>
              )}
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-fg-muted">
              <input type="checkbox" checked={bargeIn} onChange={(e) => setBargeIn(e.target.checked)} className="mt-1 accent-brand-400" />
              <span>
                Let me interrupt the agent
                <span className="block text-xs text-fg-faint">Use headphones, so the agent doesn&apos;t hear its own voice.</span>
              </span>
            </label>
            <VoiceEngines engines={speech.engines} notice={speech.voiceNotice} />
          </div>
          <div className="card space-y-1.5 p-4 text-xs">
            <div className="label">Connections</div>
            <div className={status?.sandwich?.assemblyai ? "text-emerald-300" : "text-amber-300"}>
              {status?.sandwich?.assemblyai ? "● AssemblyAI connected" : "○ AssemblyAI: add ASSEMBLYAI_API_KEY"}
            </div>
            <div className={status?.sandwich?.claude ? "text-emerald-300" : "text-amber-300"}>
              {status?.sandwich?.claude ? `● Claude connected (${status.sandwich.model})` : "○ Claude: add ANTHROPIC_API_KEY"}
            </div>
          </div>
        </aside>

        <section className="card flex flex-col items-center gap-6 p-6">
          {/* The sandwich: ears -> brain -> mouth */}
          <div className="grid w-full grid-cols-3 gap-2">
            {stages.map((s, i) => {
              const on = phase === s.key || (s.key === "listening" && phase === "connecting");
              return (
                <div key={s.key} className="relative">
                  <div
                    className={`rounded-xl border p-3 text-center transition ${
                      on ? "border-brand-400/70 bg-brand-800/50 shadow-[0_0_24px_-6px] shadow-brand-400/60" : "border-mist bg-night/40"
                    }`}
                  >
                    <div className="text-2xl">{s.icon}</div>
                    <div className="mt-1 text-[11px] uppercase tracking-wider text-fg-faint">{s.title}</div>
                    <div className="text-sm font-medium text-fg">{s.name}</div>
                    <div className="mt-0.5 h-4 text-[11px] text-brand-300">{s.stat}</div>
                  </div>
                  {i < 2 && <span className="absolute -right-2 top-1/2 z-10 -translate-y-1/2 text-fg-faint">→</span>}
                </div>
              );
            })}
          </div>

          <div className="text-center">
            {scenario.aboutCompany ? <StackAvatar size={48} className="mx-auto" /> : <div className="text-3xl">{scenario.icon}</div>}
            <div className="mt-2 font-medium text-white">
              {scenario.agentName} · {scenario.business}
            </div>
            <PoweredBy className="mt-1" />
          </div>

          <VoiceOrb state={orbState} level={useAssembly ? stt.level : speech.level} onClick={() => (phase === "speaking" ? interrupt() : running ? undefined : start())} />

          <div className="min-h-[24px] max-w-md text-center text-sm text-fg-muted" dir="auto">
            {phase === "connecting" ? "Connecting…" : partial ? `“${partial}”` : phase === "listening" ? "Listening… go ahead and speak" : ""}
          </div>

          <div className="flex gap-2">
            {!running ? (
              <button onClick={start} className="btn" disabled={!ready}>
                🎙️ {turns.length ? "Resume conversation" : "Start conversation"}
              </button>
            ) : (
              <button onClick={stop} className="btn-ghost">
                ■ Stop
              </button>
            )}
            {turns.length > 0 && !running && (
              <button onClick={reset} className="btn-ghost">
                ↺ Reset
              </button>
            )}
          </div>

          {last && (
            <div className="w-full rounded-xl border border-mist bg-night/40 p-3 text-center text-xs text-fg-muted">
              Last reply: turn detected <strong className="text-fg">{sec(last.finalizeMs)}</strong> after you stopped · Claude&apos;s first words in{" "}
              <strong className="text-fg">{sec(last.firstTextMs)}</strong> · voice started at <strong className="text-fg">{sec(last.firstAudioMs)}</strong>
              {last.tokensOut !== undefined && (
                <>
                  {" "}
                  · {last.tokensOut} tokens{last.cacheRead ? `, ${last.cacheRead.toLocaleString()} read from cache` : ""}
                </>
              )}
            </div>
          )}

          {ignored && (
            <p className="max-w-md text-center text-xs text-fg-faint" dir="auto">
              🔇 Ignored{" "}
              {ignored.reason === "background"
                ? "a background voice"
                : ignored.reason === "filler"
                  ? "a sound, not words"
                  : ignored.reason === "low-confidence"
                    ? "unclear audio"
                    : "very quiet audio"}
              : “{ignored.text.length > 60 ? `${ignored.text.slice(0, 60)}…` : ignored.text}”
            </p>
          )}

          {errors.map((e) => (
            <p key={e} className="max-w-md text-center text-sm text-amber-300">
              ⚠ {e}
            </p>
          ))}
        </section>

        <section className="card flex max-h-[720px] flex-col p-4">
          <h2 className="label">Live transcript</h2>
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {!turns.length && <p className="text-sm text-fg-faint">The conversation appears here, with how long each layer took.</p>}
            {turns.map((t, i) => (
              <div key={i} className={t.role === "user" ? "text-right" : ""}>
                <div className="text-[11px] uppercase tracking-wider text-fg-faint">{t.role === "user" ? "You" : scenario.agentName}</div>
                <div
                  dir="auto"
                  className={`mt-0.5 inline-block max-w-[95%] rounded-2xl px-3 py-2 text-left text-sm ${
                    t.role === "user" ? "bg-brand-700 text-white" : "border border-mist bg-night/60 text-fg"
                  }`}
                >
                  {t.content}
                  {t.interrupted && <span className="ml-1 text-xs text-fg-faint">(interrupted)</span>}
                </div>
                {t.metrics && (
                  <div className="mt-0.5 text-[10.5px] text-fg-faint">
                    first words {sec(t.metrics.firstTextMs)} · voice {sec(t.metrics.firstAudioMs)} · done {sec(t.metrics.totalMs)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </DemoShell>
  );
}
