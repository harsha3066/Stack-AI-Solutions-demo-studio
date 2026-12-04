"use client";

import { PoweredBy } from "@/components/Logo";
import { useEffect, useRef, useState } from "react";
import { DemoShell, ModeBadge, ScenarioPicker, useStatus } from "@/components/DemoShell";
import { beep, playRingback, playRingtone } from "@/components/tones";
import { Transcript } from "@/components/Transcript";
import { type Turn, useVoiceConversation } from "@/components/useVoiceConversation";
import { VoiceEngines } from "@/components/VoiceEngines";
import { VoiceOrb } from "@/components/VoiceOrb";
import { MuteButton } from "@/components/MuteButton";
import type { CallSummary } from "@/lib/agent";
import { formatClock, postJson } from "@/lib/client";
import { LANGUAGES, getScenario, scenariosFor } from "@/lib/scenarios";

type Direction = "inbound" | "outbound";
type Phase = "setup" | "ringing" | "connected" | "ended";
type Summary = CallSummary & { mode?: "live" };

const SENTIMENT_STYLE: Record<string, string> = {
  positive: "bg-emerald-500/15 text-emerald-300",
  neutral: "bg-zinc-500/20 text-zinc-300",
  negative: "bg-red-500/15 text-red-300",
};

export default function VoiceAgentDemo() {
  const status = useStatus();
  const [direction, setDirection] = useState<Direction>("inbound");
  const list = scenariosFor(direction);
  const [scenarioId, setScenarioId] = useState(scenariosFor("inbound")[0].id);
  const scenario = getScenario(scenarioId)!;
  const [customer, setCustomer] = useState("Rahul");
  const [phone, setPhone] = useState("+91 98765 43210");
  const [language, setLanguage] = useState("en-IN");
  const [phase, setPhase] = useState<Phase>("setup");
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [finalTurns, setFinalTurns] = useState<Turn[]>([]);
  const stopToneRef = useRef<() => void>(() => {});

  const convo = useVoiceConversation({
    scenarioId,
    language,
    customer: direction === "outbound" ? customer : undefined,
    gender: scenario.voice ?? "female",
    onAgentEnded: (turns) => endCall(turns),
  });

  useEffect(() => {
    if (phase !== "connected") return;
    const id = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 500);
    return () => clearInterval(id);
  }, [phase, startedAt]);

  useEffect(() => () => stopToneRef.current(), []);

  function chooseDirection(d: Direction) {
    if (phase !== "setup" && phase !== "ended") return;
    setDirection(d);
    setScenarioId(scenariosFor(d)[0].id);
    resetCall();
  }

  function resetCall() {
    stopToneRef.current();
    convo.reset();
    setPhase("setup");
    setSummary(null);
    setSummaryError(null);
    setFinalTurns([]);
    setElapsed(0);
  }

  function greeting() {
    return scenario.greeting.replaceAll("{{customer}}", customer.trim() || "there");
  }

  function placeCall() {
    convo.reset();
    setSummary(null);
    setSummaryError(null);
    setPhase("ringing");
    if (direction === "inbound") {
      // The presenter is the caller: hear the line ring twice, then the AI picks up.
      const stopRing = playRingback();
      const pickUp = setTimeout(connect, 4200);
      stopToneRef.current = () => {
        stopRing();
        clearTimeout(pickUp);
      };
    } else {
      // The AI is calling the "customer" (the presenter), so their phone rings.
      stopToneRef.current = playRingtone();
    }
  }

  function connect() {
    stopToneRef.current();
    beep(880, 0.12);
    setStartedAt(Date.now());
    setElapsed(0);
    setPhase("connected");
    convo.start(greeting());
  }

  async function endCall(turns: Turn[] = convo.turns, declined = false) {
    stopToneRef.current();
    convo.stop();
    beep(480, 0.25);
    setPhase("ended");
    setFinalTurns(turns);
    if (declined || turns.filter((t) => t.role === "user").length === 0) {
      setSummary({
        outcome: declined ? "Customer declined the call" : "No conversation",
        summary: declined ? "The customer rejected the call." : "The call ended before the customer spoke.",
        sentiment: "neutral",
        fields: {},
        nextAction: declined ? "Retry in 2 hours and send a WhatsApp message meanwhile." : "Retry the call later.",
      });
      return;
    }
    try {
      setSummary(
        await postJson<Summary>("/api/call-summary", {
          scenarioId,
          transcript: turns.map(({ role, content }) => ({ role, content })),
        }),
      );
    } catch (err) {
      setSummaryError((err as Error).message);
    }
  }

  const locked = phase === "ringing" || phase === "connected";

  return (
    <DemoShell
      title="AI Call Agents"
      subtitle="Voice agents that answer incoming calls and make outbound calls, then write the CRM notes automatically."
      badges={<ModeBadge status={status} />}
      howItWorks={{
        steps: [
          "The call audio is transcribed to text as the person speaks.",
          "The LLM decides the next thing to say using the business knowledge and the call goal.",
          "The reply is spoken back. When the goal is done the agent says goodbye and hangs up.",
          "After the call the transcript is analysed into outcome, sentiment and CRM fields.",
        ],
        production:
          "In production the agent sits on a real phone number from Twilio, Exotel or Plivo, using a streaming voice stack (e.g. Vapi, Retell, LiveKit Agents or Pipecat) for ~1 second response time and barge-in. Outbound campaigns are triggered from the client's CRM or a spreadsheet, and summaries, bookings and payment promises are written back via API, with a human transfer option.",
      }}
    >
      <div className="mb-5 inline-flex rounded-xl border border-white/10 bg-white/5 p-1">
        {(["inbound", "outbound"] as const).map((d) => (
          <button
            key={d}
            onClick={() => chooseDirection(d)}
            disabled={locked}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${
              direction === d ? "bg-white/15 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            {d === "inbound" ? "📥 Inbound: customer calls the business" : "📤 Outbound: AI calls the customer"}
          </button>
        ))}
      </div>

      <div className="grid flex-1 gap-6 lg:grid-cols-[300px_minmax(320px,380px)_1fr]">
        <aside className="space-y-4">
          <div className="card p-4">
            <h2 className="label">{direction === "inbound" ? "Business line" : "Campaign"}</h2>
            <ScenarioPicker
              scenarios={list}
              value={scenarioId}
              disabled={locked}
              onChange={(id) => {
                setScenarioId(id);
                resetCall();
              }}
            />
          </div>
          <div className="card space-y-3 p-4">
            {direction === "outbound" && (
              <>
                <div>
                  <label className="label" htmlFor="cust">
                    Customer name
                  </label>
                  <input id="cust" className="input" value={customer} disabled={locked} onChange={(e) => setCustomer(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="phone">
                    Phone (display only)
                  </label>
                  <input id="phone" className="input" value={phone} disabled={locked} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </>
            )}
            <div>
              <label className="label" htmlFor="lang">
                Call language
              </label>
              <select id="lang" className="input" value={language} disabled={locked} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-zinc-500">Goal: {scenario.goal}</p>
            <VoiceEngines engines={convo.engines} notice={convo.voiceNotice} />
          </div>
        </aside>

        {/* Phone */}
        <div className="flex justify-center">
          <div className="flex h-[680px] w-full max-w-[360px] flex-col items-center justify-between rounded-[2.5rem] border-[10px] border-neutral-900 bg-gradient-to-b from-zinc-900 to-black px-6 py-10 shadow-2xl shadow-black/60">
            {phase === "setup" && (
              <>
                <div className="text-center">
                  <div className="text-xs uppercase tracking-widest text-zinc-500">
                    {direction === "inbound" ? "You are the caller" : "You are the customer"}
                  </div>
                  <div className="mt-6 text-5xl">{scenario.icon}</div>
                  <div className="mt-3 text-xl font-semibold text-white">{scenario.business}</div>
                  <div className="text-sm text-zinc-400">AI agent: {scenario.agentName}</div>
                  <PoweredBy className="mt-3" />
                </div>
                <button onClick={placeCall} className="btn w-full py-3.5 text-base">
                  {direction === "inbound" ? `📞 Call ${scenario.business}` : `📤 Start call to ${customer || "customer"}`}
                </button>
              </>
            )}

            {phase === "ringing" && direction === "inbound" && (
              <>
                <div className="text-center">
                  <div className="text-sm text-zinc-400">Calling…</div>
                  <div className="mt-6 text-5xl">{scenario.icon}</div>
                  <div className="mt-3 text-xl font-semibold text-white">{scenario.business}</div>
                </div>
                <div className="pulse-ring flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-2xl">📞</div>
                <button onClick={() => endCall([], true)} className="h-14 w-14 rounded-full bg-red-600 text-xl">
                  ✕
                </button>
              </>
            )}

            {phase === "ringing" && direction === "outbound" && (
              <>
                <div className="text-center">
                  <div className="text-sm text-zinc-400">Incoming call · {phone}</div>
                  <div className="ring-shake mt-6 text-5xl">{scenario.icon}</div>
                  <div className="mt-3 text-xl font-semibold text-white">{scenario.business}</div>
                  <div className="text-xs text-zinc-500">Verified business call</div>
                </div>
                <div className="flex w-full justify-around">
                  <div className="flex flex-col items-center gap-2">
                    <button onClick={() => endCall([], true)} className="h-16 w-16 rounded-full bg-red-600 text-2xl">
                      ✕
                    </button>
                    <span className="text-xs text-zinc-400">Decline</span>
                  </div>
                  <div className="flex flex-col items-center gap-2">
                    <button onClick={connect} className="pulse-ring h-16 w-16 rounded-full bg-emerald-500 text-2xl">
                      📞
                    </button>
                    <span className="text-xs text-zinc-400">Accept</span>
                  </div>
                </div>
              </>
            )}

            {phase === "connected" && (
              <>
                <div className="text-center">
                  <div className="text-sm text-emerald-400">● {formatClock(elapsed)}</div>
                  <div className="mt-2 text-lg font-semibold text-white">{scenario.business}</div>
                  <div className="text-xs text-zinc-400">AI agent {scenario.agentName}</div>
                </div>
                <VoiceOrb
                  state={convo.state}
                  level={convo.level}
                  muted={convo.muted}
                  size={150}
                  // No tap-to-interrupt: the caller just starts talking and the agent stops to listen.
                  onClick={() => (convo.state === "idle" ? convo.start() : undefined)}
                />
                <div className="flex items-start gap-8">
                  <MuteButton variant="round" muted={convo.muted} onToggle={convo.toggleMute} />
                  <div className="flex flex-col items-center gap-1.5">
                    <button
                      onClick={() => endCall()}
                      aria-label="End call"
                      className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-2xl"
                    >
                      ✕
                    </button>
                    <span className="text-xs text-zinc-400">End call</span>
                  </div>
                </div>
              </>
            )}

            {phase === "ended" && (
              <>
                <div className="text-center">
                  <div className="text-sm text-zinc-400">Call ended</div>
                  <div className="mt-2 text-3xl font-semibold text-white">{formatClock(elapsed)}</div>
                  <div className="mt-1 text-sm text-zinc-400">{scenario.business}</div>
                </div>
                <button onClick={resetCall} className="btn w-full py-3.5">
                  ↺ New call
                </button>
              </>
            )}
          </div>
        </div>

        <section className="card flex max-h-[680px] flex-col p-4">
          {phase === "ended" ? (
            <div className="flex-1 space-y-4 overflow-y-auto">
              <h2 className="label">AI call summary · CRM notes</h2>
              {convo.error && (
                <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">⚠ Microphone: {convo.error}</p>
              )}
              {!summary && !summaryError && <div className="shimmer h-40 rounded-xl" />}
              {summaryError && <p className="text-sm text-red-300">⚠ {summaryError}</p>}
              {summary && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold text-white">{summary.outcome}</span>
                    <span className={`badge border-transparent ${SENTIMENT_STYLE[summary.sentiment]}`}>{summary.sentiment}</span>
                  </div>
                  <p className="text-sm text-zinc-300">{summary.summary}</p>
                  {Object.keys(summary.fields).length > 0 && (
                    <table className="w-full text-sm">
                      <tbody>
                        {Object.entries(summary.fields).map(([k, v]) => (
                          <tr key={k} className="border-b border-white/5">
                            <td className="py-1.5 pr-3 capitalize text-zinc-400">{k.replaceAll("_", " ")}</td>
                            <td className="py-1.5 text-white">{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <div className="rounded-xl bg-brand-500/10 px-3 py-2 text-sm text-brand-200">➜ Next action: {summary.nextAction}</div>
                </>
              )}
              <details className="text-sm">
                <summary className="cursor-pointer text-zinc-400">Full transcript ({finalTurns.length} turns)</summary>
                <Transcript
                  turns={finalTurns}
                  agentName={scenario.agentName}
                  userLabel={direction === "inbound" ? "Caller" : customer || "Customer"}
                  className="mt-3"
                />
              </details>
            </div>
          ) : (
            <>
              <h2 className="label">Live call transcript</h2>
              <Transcript
                turns={convo.turns}
                interim={convo.interim}
                agentName={scenario.agentName}
                userLabel={direction === "inbound" ? "Caller" : customer || "Customer"}
                className="flex-1"
              />
              {phase === "connected" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const input = e.currentTarget.elements.namedItem("say") as HTMLInputElement;
                    convo.sendText(input.value);
                    input.value = "";
                  }}
                  className="mt-3 flex gap-2"
                >
                  <input name="say" placeholder="Speak, or type what the caller says…" className="input" />
                  <button className="btn-ghost text-sm">Send</button>
                </form>
              )}
              {!convo.sttSupported && (
                <p className="mt-2 text-xs text-amber-300">This browser can&apos;t use the microphone here. Allow microphone access, or type your reply.</p>
              )}
              {convo.error && <p className="mt-2 text-xs text-red-300">⚠ {convo.error}</p>}
            </>
          )}
        </section>
      </div>
    </DemoShell>
  );
}
