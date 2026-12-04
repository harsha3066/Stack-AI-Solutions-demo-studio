// Server-only speech helpers.
//  - Speech-to-text: Groq Whisper (whisper-large-v3-turbo, same free key as the chat model), many languages.
//  - Text-to-speech (optional): Sarvam AI (SARVAM_API_KEY), Azure Speech (AZURE_SPEECH_KEY + AZURE_SPEECH_REGION)
//    or Groq Orpheus (GROQ_TTS=on, English only). See ttsProvider().

const GROQ = "https://api.groq.com/openai/v1";

export function groqKey() {
  return process.env.GROQ_API_KEY?.trim() || null;
}

/** Groq's Orpheus voice is opt-in (GROQ_TTS=on) because the Groq org admin must accept its terms first. */
export function groqTtsEnabled() {
  return !!groqKey() && /^(on|true|1|yes)$/i.test(process.env.GROQ_TTS?.trim() ?? "");
}

/**
 * `prompt`: vocabulary hint (names, places, terms) so Whisper spells them right; Whisper reads up to ~224 tokens.
 * `model`: overrides the default model (the full whisper-large-v3 is used for Telugu and Hindi).
 */
export async function transcribe(audio: Blob, language?: string, prompt?: string, model?: string): Promise<string> {
  const key = groqKey();
  if (!key) throw new Error("Speech-to-text needs GROQ_API_KEY");
  const form = new FormData();
  const ext = audio.type.includes("mp4") ? "mp4" : audio.type.includes("ogg") ? "ogg" : audio.type.includes("wav") ? "wav" : "webm";
  form.append("file", audio, `speech.${ext}`);
  form.append("model", model || process.env.GROQ_STT_MODEL?.trim() || "whisper-large-v3-turbo");
  form.append("response_format", "json");
  form.append("temperature", "0");
  if (language && language !== "auto") form.append("language", language.split("-")[0]); // "auto" = let Whisper detect
  if (prompt) form.append("prompt", prompt.slice(0, 800));

  const res = await fetch(`${GROQ}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Whisper returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return String(data?.text ?? "").trim();
}

export type VoiceGender = "female" | "male";

export function voiceFor(gender: VoiceGender) {
  return gender === "male"
    ? process.env.GROQ_TTS_VOICE_MALE?.trim() || "troy"
    : process.env.GROQ_TTS_VOICE_FEMALE?.trim() || "hannah";
}

export type TtsResult = { ok: true; audio: ArrayBuffer; contentType: string } | { ok: false; status: number; code: string; message: string };

// ---------- Text-to-speech providers ----------
// The server makes the audio, so every browser (Chrome, Edge, Firefox, Safari, phones) hears the same natural voice.
// Order: Sarvam AI (Indian languages) -> Azure Speech (same neural voices as Microsoft Edge) -> Groq Orpheus (English).
// Without any of them, the browser's own voices are used.

const AZURE_VOICES: Record<string, { female: string; male: string }> = {
  "en-IN": { female: "en-IN-NeerjaNeural", male: "en-IN-PrabhatNeural" },
  "en-US": { female: "en-US-JennyNeural", male: "en-US-GuyNeural" },
  "hi-IN": { female: "hi-IN-SwaraNeural", male: "hi-IN-MadhurNeural" },
  "te-IN": { female: "te-IN-ShrutiNeural", male: "te-IN-MohanNeural" },
  "ta-IN": { female: "ta-IN-PallaviNeural", male: "ta-IN-ValluvarNeural" },
};
const SARVAM_LANGS = ["en-IN", "hi-IN", "te-IN", "ta-IN", "kn-IN", "ml-IN", "mr-IN", "bn-IN", "gu-IN", "pa-IN", "od-IN"];

type Provider = { name: "Sarvam" | "Azure" | "Groq"; languages: string[] };

/** The server voice in use, and the languages it can speak (null = browser voices only). */
export function ttsProvider(): Provider | null {
  const env = process.env;
  if (env.SARVAM_API_KEY?.trim()) return { name: "Sarvam", languages: [...SARVAM_LANGS, "en-US"] };
  if (env.AZURE_SPEECH_KEY?.trim() && env.AZURE_SPEECH_REGION?.trim()) return { name: "Azure", languages: Object.keys(AZURE_VOICES) };
  if (groqTtsEnabled()) return { name: "Groq", languages: ["en-IN", "en-US"] };
  return null;
}

async function failure(res: Response): Promise<TtsResult> {
  const body = await res.text().catch(() => "");
  let code = "error";
  let message = body.slice(0, 300) || `HTTP ${res.status}`;
  try {
    const err = JSON.parse(body)?.error;
    code = err?.code ?? code;
    message = err?.message ?? message;
  } catch {}
  return { ok: false, status: res.status || 502, code, message };
}

async function synthesizeSarvam(text: string, gender: VoiceGender, lang: string): Promise<TtsResult> {
  const env = process.env;
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": env.SARVAM_API_KEY!.trim(), "Content-Type": "application/json" },
    body: JSON.stringify({
      text: text.slice(0, 2500),
      language_code: SARVAM_LANGS.includes(lang) ? lang : "en-IN",
      model: env.SARVAM_TTS_MODEL?.trim() || "bulbul:v3",
      speaker: gender === "male" ? env.SARVAM_VOICE_MALE?.trim() || "shubh" : env.SARVAM_VOICE_FEMALE?.trim() || "ritu",
      pace: 1.05,
      output_audio_codec: "mp3",
      speech_sample_rate: 24000,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) return failure(res);
  const data = await res.json();
  const b64 = Array.isArray(data?.audios) ? data.audios.join("") : "";
  if (!b64) return { ok: false, status: 502, code: "empty", message: "Sarvam returned no audio" };
  const buf = Buffer.from(b64, "base64");
  return { ok: true, audio: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, contentType: "audio/mpeg" };
}

const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

async function synthesizeAzure(text: string, gender: VoiceGender, lang: string): Promise<TtsResult> {
  const env = process.env;
  const voices = AZURE_VOICES[lang] ?? AZURE_VOICES["en-IN"];
  const locale = AZURE_VOICES[lang] ? lang : "en-IN";
  const voice = voices[gender];
  const res = await fetch(`https://${env.AZURE_SPEECH_REGION!.trim()}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY!.trim(),
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "stack-ai-demos",
    },
    body: `<speak version='1.0' xml:lang='${locale}'><voice xml:lang='${locale}' name='${voice}'>${xmlEscape(text.slice(0, 3000))}</voice></speak>`,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) return failure(res);
  return { ok: true, audio: await res.arrayBuffer(), contentType: res.headers.get("content-type") || "audio/mpeg" };
}

async function synthesizeGroq(text: string, gender: VoiceGender): Promise<TtsResult> {
  const key = groqKey()!;
  const res = await fetch(`${GROQ}/audio/speech`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.GROQ_TTS_MODEL?.trim() || "canopylabs/orpheus-v1-english",
      input: text,
      voice: voiceFor(gender),
      response_format: "wav",
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const contentType = res.headers.get("content-type") ?? "";
  if (res.ok && contentType.startsWith("audio")) return { ok: true, audio: await res.arrayBuffer(), contentType };
  return failure(res);
}

export async function synthesize(text: string, gender: VoiceGender, lang = "en-IN"): Promise<TtsResult> {
  const provider = ttsProvider();
  if (!provider) return { ok: false, status: 503, code: "tts_off", message: "No server voice is configured; the browser voice is used." };
  if (!provider.languages.includes(lang)) {
    return { ok: false, status: 422, code: "language_unsupported", message: `${provider.name} voice doesn't speak ${lang}` };
  }
  if (provider.name === "Sarvam") return synthesizeSarvam(text, gender, lang);
  if (provider.name === "Azure") return synthesizeAzure(text, gender, lang);
  return synthesizeGroq(text, gender);
}
