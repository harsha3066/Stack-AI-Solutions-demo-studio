"use client";

import { PoweredBy, StackAvatar } from "@/components/Logo";
import { useState } from "react";
import { DemoShell, ModeBadge, ScenarioPicker, useStatus } from "@/components/DemoShell";
import { Transcript } from "@/components/Transcript";
import { useVoiceConversation } from "@/components/useVoiceConversation";
import { VoiceEngines } from "@/components/VoiceEngines";
import { VoiceOrb } from "@/components/VoiceOrb";
import { MuteButton } from "@/components/MuteButton";
import { LANGUAGES, getScenario, scenariosFor } from "@/lib/scenarios";

const SCENARIOS = scenariosFor("voice");

export default function VoiceChatDemo() {
  const status = useStatus();
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const [language, setLanguage] = useState("en-IN");
  const [typed, setTyped] = useState("");
  const scenario = getScenario(scenarioId)!;
  const convo = useVoiceConversation({ scenarioId, language, gender: scenario.voice ?? "female" });

  function onOrbClick() {
    if (convo.state === "speaking") return convo.interrupt();
    if (convo.state === "listening" || convo.state === "thinking") return convo.stop();
    convo.start(scenario.greeting);
  }

  function changeScenario(id: string) {
    convo.reset();
    setScenarioId(id);
  }

  return (
    <DemoShell
      title="AI Voice Chat"
      subtitle="A hands-free voice assistant for websites, apps and kiosks. Just talk; it listens, thinks and answers out loud, in several Indian languages."
      badges={<ModeBadge status={status} />}
      howItWorks={{
        steps: [
          "The browser's speech recognition turns the visitor's voice into text.",
          "The text goes to the LLM with the business's knowledge and voice-style rules (short, spoken answers).",
          "The reply is spoken back with text-to-speech, then the mic re-opens automatically.",
        ],
        production:
          "For production we swap browser speech for streaming speech services (e.g. Deepgram or Whisper for STT, ElevenLabs or Azure Neural TTS for natural voices) or a speech-to-speech realtime model, giving sub-second replies, barge-in and custom brand voices. It embeds as a widget on the client's site and can trigger actions like bookings through tool calls.",
      }}
    >
      <div className="grid flex-1 gap-6 lg:grid-cols-[300px_1fr_380px]">
        <aside className="space-y-4">
          <div className="card p-4">
            <h2 className="label">Assistant</h2>
            <ScenarioPicker scenarios={SCENARIOS} value={scenarioId} onChange={changeScenario} />
          </div>
          <div className="card space-y-3 p-4">
            <div>
              <label className="label" htmlFor="lang">
                Language
              </label>
              <select
                id="lang"
                value={language}
                onChange={(e) => {
                  convo.stop();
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
            </div>
            <VoiceEngines engines={convo.engines} notice={convo.voiceNotice} />
          </div>
        </aside>

        <section className="card flex flex-col items-center justify-center gap-8 p-8">
          <div className="text-center">
            {scenario.aboutCompany ? <StackAvatar size={52} className="mx-auto" /> : <div className="text-3xl">{scenario.icon}</div>}
            <div className="mt-2 font-medium text-white">
              {scenario.agentName} · {scenario.business}
            </div>
            <PoweredBy className="mt-1.5" />
          </div>
          <VoiceOrb state={convo.state} level={convo.level} muted={convo.muted} onClick={onOrbClick} />
          <div className="flex gap-2">
            {convo.state === "idle" ? (
              <button onClick={() => convo.start(scenario.greeting)} className="btn">
                🎙️ {convo.turns.length ? "Resume conversation" : "Start conversation"}
              </button>
            ) : (
              <>
                <MuteButton muted={convo.muted} onToggle={convo.toggleMute} />
                <button onClick={convo.stop} className="btn-ghost">
                  ■ Stop
                </button>
              </>
            )}
            {convo.turns.length > 0 && (
              <button onClick={convo.reset} className="btn-ghost">
                ↺ Reset
              </button>
            )}
          </div>
          {!convo.sttSupported && (
            <p className="max-w-md text-center text-sm text-amber-300">
              This browser can&apos;t use the microphone here. Allow microphone access, or type below.
            </p>
          )}
          {convo.error && <p className="max-w-md text-center text-sm text-red-300">⚠ {convo.error}</p>}
        </section>

        <section className="card flex max-h-[640px] flex-col p-4">
          <h2 className="label">Live transcript</h2>
          <Transcript turns={convo.turns} interim={convo.interim} agentName={scenario.agentName} className="flex-1" />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              convo.sendText(typed);
              setTyped("");
            }}
            className="mt-3 flex gap-2"
          >
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type a message…" className="input" />
            <button className="btn-ghost text-sm" disabled={!typed.trim()}>
              Send
            </button>
          </form>
        </section>
      </div>
    </DemoShell>
  );
}
