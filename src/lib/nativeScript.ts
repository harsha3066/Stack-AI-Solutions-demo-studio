// Server-only: keep transcripts in the language the caller picked.
// Whisper sometimes writes Telugu (or Hindi) speech in English: translated, or in Latin letters ("naku appointment
// kavali"). For those languages we (1) give Whisper a hint written in the right script, (2) check the script of
// what came back, and (3) if it is still in Latin letters, have the chat AI rewrite it in the right script.

import { llmChat } from "./llm";

type ScriptInfo = { name: string; range: RegExp; example: string };

const SCRIPTS: Record<string, ScriptInfo> = {
  te: {
    name: "Telugu",
    range: /[ఀ-౿]/g,
    // A natural spoken line: tells Whisper to write Telugu in Telugu script, numbers as digits.
    example: "నమస్కారం అండి. నాకు రేపు ఉదయం అపాయింట్‌మెంట్ కావాలి. నా ఫోన్ నంబర్ 98480 12345.",
  },
  hi: {
    name: "Hindi",
    range: /[ऀ-ॿ]/g,
    example: "नमस्ते जी। मुझे कल सुबह अपॉइंटमेंट चाहिए। मेरा फ़ोन नंबर 98480 12345 है।",
  },
};

export const scriptFor = (language?: string) => (language ? SCRIPTS[language.split("-")[0].toLowerCase()] : undefined);

/** Whisper hint in the caller's script, with the business's names after it. */
export function nativePrompt(language: string | undefined, vocabulary?: string) {
  const s = scriptFor(language);
  if (!s) return vocabulary;
  return vocabulary ? `${vocabulary}\n${s.example}` : s.example; // the native line last: it sets the script
}

/** True when the text is mostly written in the language's own script (digits and punctuation don't count). */
export function inNativeScript(text: string, language?: string) {
  const s = scriptFor(language);
  if (!s || !text.trim()) return true;
  const native = text.match(s.range)?.length ?? 0;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  return native > 0 && native * 2 >= latin; // names like "CareFirst Hospital" in Latin letters are fine
}

/** Rewrites a transcript that came back in Latin letters / English into the caller's script. */
export async function toNativeScript(text: string, language?: string): Promise<string> {
  const s = scriptFor(language);
  if (!s || inNativeScript(text, language)) return text;
  const out = await llmChat(
    [
      {
        role: "system",
        content: `You fix speech-to-text output. The caller spoke ${s.name}, but the transcript came back in Latin letters or in English. Write what the caller said in ${s.name} script, the way a ${s.name} speaker would say it. If it is romanised ${s.name}, convert it to ${s.name} script word by word. If it is an English translation, say it in natural, everyday spoken ${s.name}. Keep digits, phone numbers, times, prices and names exactly as they are (names may stay in English letters). Reply with the ${s.name} text only, nothing else.`,
      },
      { role: "user", content: text },
    ],
    { maxTokens: 400, reasoning: "low" },
  ).catch(() => "");
  return out && inNativeScript(out, language) ? out.trim() : text;
}
