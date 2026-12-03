"use client";

import type { SpeechEngines } from "./useSpeech";

const ON = "border-emerald-400/30 bg-emerald-400/10 text-emerald-300";
const OFF = "border-white/15 text-zinc-400";
const LANG_NAMES: Record<string, string> = { en: "English", hi: "Hindi", te: "Telugu", ta: "Tamil" };

/** "Microsoft Neerja Online (Natural) - English (India)" -> "Neerja"; "Google हिन्दी" stays as it is. */
function shortVoiceName(name: string) {
  return name.replace(/^Microsoft\s+/i, "").replace(/\s+(Online|\().*$/i, "").replace(/\s+-\s+.*$/, "");
}

/** Status line showing which speech engines are active, with a hint when this browser can't speak the language well. */
export function VoiceEngines({ engines, notice, className = "" }: { engines: SpeechEngines; notice?: string | null; className?: string }) {
  const langName = LANG_NAMES[engines.lang.split("-")[0]] ?? engines.lang;
  const server = engines.tts === "natural";
  const voiceGood = server || engines.browserVoiceNatural;
  const voiceLabel = server
    ? `Natural voice · ${engines.ttsProvider}`
    : engines.browserVoice
      ? `${engines.browserVoiceNatural ? "Natural voice" : "Basic voice"} · ${shortVoiceName(engines.browserVoice)}`
      : `No ${langName} voice in this browser`;
  return (
    <div className={`space-y-1.5 text-xs ${className}`}>
      <div className="flex flex-wrap gap-1.5">
        <span className={`badge ${engines.stt === "browser" ? OFF : ON}`}>
          🎙 {engines.stt === "assemblyai" ? "AssemblyAI streaming" : engines.stt === "whisper" ? "Whisper speech-to-text" : "Browser speech-to-text"}
        </span>
        <span className={`badge ${voiceGood ? ON : OFF}`} title={engines.browserVoice ?? undefined}>
          🔊 {voiceLabel}
        </span>
      </div>
      {!server && !engines.browserVoice && (
        <p className="text-amber-300/90">
          This browser has no {langName} voice, so replies are shown as text. Add a free Sarvam AI or Azure Speech key on the server to hear{" "}
          {langName} in every browser.
        </p>
      )}
      {!server && engines.browserVoice && !engines.browserVoiceNatural && (
        <p className="text-zinc-400">Using this device&apos;s built-in {langName} voice. A Sarvam AI or Azure Speech key gives a natural voice in every browser.</p>
      )}
      {notice && <p className="text-amber-300/90">{notice}</p>}
    </div>
  );
}
