"use client";

// Hands-free voice loop: listen -> send to the agent -> speak the reply -> listen again.
// Used by the inbound/outbound Voice Agent demo (and the archived Voice Chat demo).

import { useCallback, useEffect, useRef, useState } from "react";
import { parseReply, postJson, sendChat } from "@/lib/client";
import type { ChatMessage } from "@/lib/llm";
import { getScenario, keytermsFor } from "@/lib/scenarios";
import { watchBargeIn } from "./bargeWatch";
import { assemblySupports, useAssemblyStream } from "./useAssemblyStream";
import { type VoiceGender, useSpeech } from "./useSpeech";
import type { VoiceState } from "./VoiceOrb";

/** `shown`: how many characters of an agent line have been spoken so far (live transcript); undefined = all. */
export type Turn = ChatMessage & { at: number; shown?: number };

// Is AssemblyAI streaming set up on the server? (asked once per page load)
let assemblyPromise: Promise<boolean> | null = null;
function assemblyAvailable() {
  assemblyPromise ??= fetch("/api/status")
    .then((r) => r.json())
    .then((s) => !!s?.sandwich?.assemblyai)
    .catch(() => false);
  return assemblyPromise;
}

/** After a finished turn, wait this long for more words before answering (people pause mid-number or mid-address). */
const MERGE_MS = 900;
const MERGE_AFTER_DIGITS_MS = 1800;

// Opening lines translated into the chosen language, per scenario + language + customer name.
const greetingCache = new Map<string, Promise<string>>();
const isEnglish = (language: string) => language.toLowerCase().startsWith("en");

function fetchGreeting(scenarioId: string, language: string, customer?: string): Promise<string> {
  const key = `${scenarioId}|${language}|${customer ?? ""}`;
  let p = greetingCache.get(key);
  if (!p) {
    p = postJson<{ greeting: string }>("/api/greeting", { scenarioId, language, customer }).then((r) => r.greeting);
    p.catch(() => greetingCache.delete(key)); // try again next time
    greetingCache.set(key, p);
  }
  return p;
}

export function useVoiceConversation(opts: {
  scenarioId: string;
  language: string;
  customer?: string;
  gender?: VoiceGender;
  /** Called when the agent ends the conversation itself (said goodbye). */
  onAgentEnded?: (turns: Turn[]) => void;
}) {
  const speech = useSpeech(opts.language, opts.gender, opts.scenarioId);
  const [state, setState] = useState<VoiceState>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"live" | null>(null);
  const turnsRef = useRef<Turn[]>([]);
  const activeRef = useRef(false);
  // Mute: the agent can't hear the caller (like the mute key on a phone). The call stays open.
  const [muted, setMutedState] = useState(false);
  const mutedRef = useRef(false);
  const unmuteWaitRef = useRef<(() => void) | null>(null);
  const stopWatchRef = useRef<(() => void) | null>(null);
  const thinkingRef = useRef(false);
  const genRef = useRef(0); // bumping this cancels any running listen loop
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  // Translate the opening line ahead of time when a non-English language is picked, so the call starts instantly.
  const { scenarioId, language, customer } = opts;
  useEffect(() => {
    if (isEnglish(language)) return;
    const t = setTimeout(() => fetchGreeting(scenarioId, language, customer).catch(() => {}), customer ? 700 : 0);
    return () => clearTimeout(t);
  }, [scenarioId, language, customer]);

  const push = useCallback((t: ChatMessage) => {
    turnsRef.current = [...turnsRef.current, { ...t, at: Date.now() }];
    setTurns(turnsRef.current);
  }, []);

  // ---------- Listening with AssemblyAI (English, Hindi) ----------
  // One stream stays open for the whole call (muted while the agent talks). Each caller turn is the final
  // transcript from AssemblyAI, plus any words that follow within a short pause, so "98480… 12345" stays one turn.
  const [assemblyOn, setAssemblyOn] = useState(false);
  useEffect(() => {
    assemblyAvailable().then(setAssemblyOn);
  }, []);
  const useAssembly = assemblyOn && assemblySupports(language);
  const [liveText, setLiveText] = useState("");
  const waiterRef = useRef<((text: string) => void) | null>(null);
  const bufferRef = useRef("");
  const mergeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamLiveRef = useRef(false);

  const deliver = useCallback(() => {
    mergeTimerRef.current = null;
    const text = bufferRef.current.trim();
    bufferRef.current = "";
    const waiter = waiterRef.current;
    waiterRef.current = null;
    setLiveText("");
    waiter?.(text);
  }, []);
  const scheduleDelivery = useCallback(
    (lastText: string) => {
      if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current);
      mergeTimerRef.current = setTimeout(deliver, /\d[\s.,]*$/.test(lastText) ? MERGE_AFTER_DIGITS_MS : MERGE_MS);
    },
    [deliver],
  );

  // ---------- Barge-in: the caller talks over the agent ----------
  // The mic stays open while the agent speaks. As soon as the caller says a couple of real words, the agent
  // stops mid-sentence and listens. The agent's own voice coming back through the speakers is recognised
  // (its words match what the agent is saying) and ignored.
  const agentLineRef = useRef(""); // what the agent is saying now (or just said)
  const agentSpeakingRef = useRef(false);
  const agentEndedAtRef = useRef(0);
  const bargedRef = useRef(false);
  const bargeWordsRef = useRef(""); // words caught while the caller talked over the agent (non-AssemblyAI calls)

  // While the agent talks, anything that mostly repeats its words is its own voice. Right after it stops, only a
  // clear repeat (3+ words, mostly the agent's) counts: short answers that reuse the agent's words ("Cardiology",
  // "Tomorrow works") are the caller answering, not an echo.
  const isEcho = useCallback((heard: string) => {
    const words = (t: string) =>
      t
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length > 1);
    const speaking = agentSpeakingRef.current;
    if (!speaking && Date.now() - agentEndedAtRef.current > 1500) return false;
    const heardWords = words(heard);
    if (!heardWords.length) return speaking;
    if (!speaking && heardWords.length < 3) return false;
    const agentWords = new Set(words(agentLineRef.current));
    return heardWords.filter((w) => agentWords.has(w)).length / heardWords.length >= (speaking ? 0.6 : 0.75);
  }, []);
  const lastPartialAtRef = useRef(0); // when the caller's words last arrived (live), so silence isn't declared mid-sentence

  const assembly = useAssemblyStream({
    isEcho: (text) => isEcho(text),
    onPartial: (text, bargeOk) => {
      if (text) lastPartialAtRef.current = Date.now();
      // The caller starts talking while the agent speaks: stop the agent and listen.
      if (text && agentSpeakingRef.current && !bargedRef.current && bargeOk && !isEcho(text)) {
        bargedRef.current = true;
        speech.stopSpeaking();
      }
      if (!waiterRef.current && !bargedRef.current) return;
      if (isEcho(text)) return;
      setLiveText([bufferRef.current, text].filter(Boolean).join(" "));
      // Still talking: don't answer yet.
      if (text && mergeTimerRef.current) {
        clearTimeout(mergeTimerRef.current);
        mergeTimerRef.current = null;
      }
    },
    onFinal: (text) => {
      if (isEcho(text)) return; // the agent's own voice, picked up by the mic
      // Words said while the agent was still talking are kept and answered next.
      bufferRef.current = `${bufferRef.current} ${text}`.trim();
      setLiveText(bufferRef.current);
      if (waiterRef.current) scheduleDelivery(text);
    },
    onIgnored: () => {
      // Background voice or noise: if the caller already said something, answer that.
      if (bufferRef.current && !mergeTimerRef.current) scheduleDelivery(bufferRef.current);
    },
  });

  /** Opens the AssemblyAI stream once per call (it stays open, also while the agent speaks, for barge-in). */
  const streamStartRef = useRef<Promise<void> | null>(null); // the connection being opened, shared by callers
  const ensureStream = useCallback(() => {
    if (streamLiveRef.current) return Promise.resolve();
    streamStartRef.current ??= (async () => {
      const { scenarioId: id, language: lang } = optsRef.current;
      const scenario = getScenario(id);
      const ok = await assembly.start(lang, scenario ? keytermsFor(scenario) : undefined);
      if (!ok) throw new Error("Couldn't start listening. Allow the microphone for this site, then tap the orb to try again.");
      streamLiveRef.current = true;
    })().finally(() => {
      streamStartRef.current = null;
    });
    return streamStartRef.current;
  }, [assembly]);

  const listenAssembly = useCallback(async (): Promise<string> => {
    await ensureStream();
    assembly.setMuted(mutedRef.current);
    bargedRef.current = false;
    return new Promise<string>((resolve) => {
      waiterRef.current = resolve;
      // The caller already started talking over the agent: answer once they finish.
      if (bufferRef.current) scheduleDelivery(bufferRef.current);
      // Nobody spoke for a while: report silence (the loop counts silent turns). Never while words are still
      // arriving: that would wipe what the caller is saying from the live transcript.
      const checkSilence = () => {
        if (waiterRef.current !== resolve || bufferRef.current || mergeTimerRef.current) return;
        if (Date.now() - lastPartialAtRef.current < 4000) return void setTimeout(checkSilence, 2000);
        deliver();
      };
      setTimeout(checkSilence, 12_000);
    });
  }, [assembly, deliver, ensureStream, scheduleDelivery]);

  const stopAssembly = useCallback(() => {
    if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current);
    mergeTimerRef.current = null;
    bufferRef.current = "";
    waiterRef.current?.("");
    waiterRef.current = null;
    setLiveText("");
    streamLiveRef.current = false;
    assembly.stop();
  }, [assembly]);

  /** Updates how much of the last agent line is visible (whole words only). */
  const showSpoken = useCallback((fraction: number | null) => {
    const turns = turnsRef.current;
    const last = turns.at(-1);
    if (!last || last.role !== "assistant") return;
    let shown: number | undefined;
    if (fraction !== null && fraction < 1) {
      const target = Math.round(fraction * last.content.length);
      const space = last.content.indexOf(" ", target);
      shown = space === -1 ? last.content.length : space;
    }
    if (shown === last.shown) return;
    turnsRef.current = [...turns.slice(0, -1), { ...last, shown }];
    setTurns(turnsRef.current);
  }, []);

  /**
   * Adds an agent line to the transcript and speaks it with the mic muted (so the agent doesn't hear itself).
   * The words appear in the transcript as they are spoken.
   */
  const say = useCallback(
    async (text: string) => {
      turnsRef.current = [...turnsRef.current, { role: "assistant", content: text, at: Date.now(), shown: 0 }];
      setTurns(turnsRef.current);
      agentLineRef.current = text;
      agentSpeakingRef.current = true;
      bargedRef.current = false;
      // AssemblyAI: the mic stays open so the caller can talk over the agent (barge-in).
      let stopWatching: (() => void) | null = null;
      if (useAssembly) {
        // Connect in parallel (first line of the call) so speaking doesn't wait for the connection.
        assembly.setMuted(mutedRef.current);
        void ensureStream().catch(() => {});
      } else if (speech.sttSupported && !mutedRef.current) {
        // Other languages (e.g. Telugu): a separate watcher notices the caller talking over the agent.
        stopWatching = watchBargeIn({
          lang: optsRef.current.language,
          agentText: text,
          clientLevel: speech.clientLevel(),
          onBarge: (heardSoFar) => {
            bargedRef.current = true;
            bargeWordsRef.current = heardSoFar;
            speech.stopSpeaking();
          },
        });
      }
      stopWatchRef.current = stopWatching;
      await speech.speak(text, (f) => showSpoken(f));
      stopWatching?.();
      stopWatchRef.current = null;
      agentSpeakingRef.current = false;
      agentEndedAtRef.current = Date.now();
      const last = turnsRef.current.at(-1);
      if (bargedRef.current && last?.role === "assistant" && last.shown !== undefined && last.shown < last.content.length) {
        // Cut off by the caller: keep only what was actually said, so the AI knows where it was interrupted.
        turnsRef.current = [...turnsRef.current.slice(0, -1), { ...last, content: `${last.content.slice(0, last.shown).trim()} …`, shown: undefined }];
        setTurns(turnsRef.current);
      } else {
        showSpoken(null); // finished: show the whole line
      }
    },
    [assembly, ensureStream, showSpoken, speech, useAssembly],
  );

  /**
   * Sends the current history and speaks the reply, unless a newer turn (generation) took over.
   * Returns true if the agent ended the conversation.
   */
  const agentRespond = useCallback(
    async (gen: number) => {
      setState("thinking");
      const { scenarioId, language, customer } = optsRef.current;
      thinkingRef.current = true;
      let res;
      try {
        res = await sendChat(
          scenarioId,
          turnsRef.current.map(({ role, content }) => ({ role, content })),
          { language, customer },
        );
      } finally {
        thinkingRef.current = false;
      }
      setMode(res.mode);
      const { text, endCall } = parseReply(res.reply);
      if (genRef.current !== gen || !activeRef.current) {
        push({ role: "assistant", content: text }); // superseded: keep the line, but don't speak it
        return endCall;
      }
      setState("speaking");
      await say(text);
      return endCall;
    },
    [push, say],
  );

  const finishByAgent = useCallback(() => {
    genRef.current++;
    activeRef.current = false;
    speech.stopAll();
    stopAssembly();
    setState("idle");
    optsRef.current.onAgentEnded?.(turnsRef.current);
  }, [speech, stopAssembly]);

  const loop = useCallback(async () => {
    const gen = ++genRef.current;
    const alive = () => activeRef.current && genRef.current === gen;
    let silent = 0;
    while (alive()) {
      setState("listening");
      if (mutedRef.current) {
        // Muted: wait for unmute (or the end of the call) without listening or counting silence.
        await new Promise<void>((resolve) => {
          unmuteWaitRef.current = resolve;
        });
        if (!alive()) return;
        continue;
      }
      let heard = "";
      try {
        heard = useAssembly ? await listenAssembly() : await speech.listen();
        // Words the caller said while talking over the agent were heard by the watcher, before recording
        // started: put them in front, unless the recording already has them.
        const early = bargeWordsRef.current.trim();
        bargeWordsRef.current = "";
        if (early && !heard.toLowerCase().includes(early.toLowerCase().split(/\s+/).slice(0, 2).join(" "))) {
          heard = heard ? `${early} ${heard}` : early;
        }
      } catch (err) {
        if (!alive()) return;
        setError((err as Error).message);
        activeRef.current = false;
        break;
      }
      if (!alive()) return;
      if (mutedRef.current) continue; // muted while listening: drop what was half-heard
      if (!heard) {
        if (++silent >= 3) {
          activeRef.current = false; // pause after ~3 silent attempts
          setError(
            "I couldn't hear you. Check that the right microphone is selected and not muted (🔒 icon in the address bar → Microphone), then tap the orb to try again.",
          );
          break;
        }
        continue;
      }
      silent = 0;
      push({ role: "user", content: heard });
      try {
        const ended = await agentRespond(gen);
        if (!alive()) return;
        if (ended) return finishByAgent();
      } catch (err) {
        if (!alive()) return;
        setError((err as Error).message);
      }
    }
    if (genRef.current === gen) setState("idle");
  }, [agentRespond, finishByAgent, listenAssembly, push, speech, useAssembly]);

  /** Start (or resume) the hands-free conversation. The agent greets first if nothing was said yet. */
  const start = useCallback(
    async (greeting?: string) => {
      if (activeRef.current) return;
      setError(null);
      activeRef.current = true;
      const gen = ++genRef.current;
      if (turnsRef.current.length === 0 && greeting) {
        // Greetings are written in English; speak them in the chosen language (falls back to English on error).
        let opening = greeting;
        const { scenarioId, language, customer } = optsRef.current;
        if (!isEnglish(language)) {
          setState("thinking");
          opening = await fetchGreeting(scenarioId, language, customer).catch(() => greeting);
          if (genRef.current !== gen || !activeRef.current) return;
        }
        setState("speaking");
        await say(opening);
        if (genRef.current !== gen || !activeRef.current) return;
      }
      if (!useAssembly && !speech.sttSupported) {
        // Browser can't listen (Firefox/Safari): stay idle and let the presenter type instead.
        activeRef.current = false;
        setState("idle");
        return;
      }
      loop();
    },
    [loop, say, speech, useAssembly],
  );

  const stop = useCallback(() => {
    genRef.current++;
    activeRef.current = false;
    speech.stopAll();
    stopAssembly();
    unmuteWaitRef.current?.();
    unmuteWaitRef.current = null;
    mutedRef.current = false; // a new conversation starts unmuted
    setMutedState(false);
    setState("idle");
  }, [speech, stopAssembly]);

  /** Mute or unmute the caller's microphone. While muted the agent hears nothing, and the call stays open. */
  const setMuted = useCallback(
    (m: boolean) => {
      mutedRef.current = m;
      setMutedState(m);
      if (m) {
        assembly.setMuted(true);
        // Drop anything half-heard, and release a pending turn (the loop then waits for unmute).
        if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current);
        mergeTimerRef.current = null;
        bufferRef.current = "";
        bargeWordsRef.current = "";
        setLiveText("");
        const waiter = waiterRef.current;
        waiterRef.current = null;
        waiter?.("");
        speech.cancelListen();
        stopWatchRef.current?.();
        stopWatchRef.current = null;
      } else {
        if (streamLiveRef.current) assembly.setMuted(false);
        unmuteWaitRef.current?.();
        unmuteWaitRef.current = null;
      }
    },
    [assembly, speech],
  );
  const toggleMute = useCallback(() => setMuted(!mutedRef.current), [setMuted]);

  /** Cut the agent off mid-sentence; the loop continues by listening. */
  const interrupt = useCallback(() => speech.stopSpeaking(), [speech]);

  /** Typed input (no mic, noisy room, or presenter shortcut). Interrupts the agent if it is speaking. */
  const sendText = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || thinkingRef.current) return;
      const wasHandsFree = activeRef.current;
      const gen = ++genRef.current; // supersedes the listen loop and any earlier typed turn
      speech.stopAll();
      waiterRef.current?.(""); // release a pending AssemblyAI turn (the stream stays open)
      waiterRef.current = null;
      push({ role: "user", content: clean });
      activeRef.current = true;
      try {
        const ended = await agentRespond(gen);
        if (genRef.current !== gen) return;
        if (ended) return finishByAgent();
      } catch (err) {
        if (genRef.current !== gen) return;
        setError((err as Error).message);
      }
      activeRef.current = false;
      setState("idle");
      if (wasHandsFree && (useAssembly || speech.sttSupported)) start();
    },
    [agentRespond, finishByAgent, push, speech, start, useAssembly],
  );

  const reset = useCallback(() => {
    stop();
    turnsRef.current = [];
    setTurns([]);
    setError(null);
  }, [stop]);

  return {
    state,
    turns,
    error: error ?? assembly.error,
    mode,
    interim: muted ? "" : useAssembly ? liveText : speech.interim,
    level: muted ? 0 : useAssembly ? assembly.level : speech.level,
    muted,
    toggleMute,
    engines: useAssembly ? { ...speech.engines, stt: "assemblyai" as const } : speech.engines,
    voiceNotice: speech.voiceNotice,
    sttSupported: useAssembly || speech.sttSupported,
    voiceName: speech.voiceName,
    start,
    stop,
    interrupt,
    sendText,
    reset,
    isActive: () => activeRef.current,
  };
}
