// Picks the best built-in browser voice for a language and gender, in any browser:
//   Microsoft Edge:  "Online (Natural)" neural voices, e.g. en-IN Neerja/Prabhat, hi-IN Swara/Madhur,
//                    te-IN Shruti/Mohan, ta-IN Pallavi/Valluvar.
//   Google Chrome:   "Google" online voices, e.g. Google US English, Google UK English Female/Male, Google हिन्दी
//                    (Chrome has no Telugu or Tamil voice of its own).
//   Firefox/Safari:  the operating system's voices (Windows, macOS, iOS, Android).
// When no voice speaks the language, null is returned (the caller shows text instead of using a wrong voice).
// For the same natural voices in every browser, configure a server voice (Sarvam AI or Azure Speech).

export type VoiceGender = "female" | "male";
type VoiceLike = { name: string; lang: string; localService: boolean };

const MALE =
  /\b(prabhat|madhur|mohan|valluvar|kunal|ravi|hemant|guy|davis|tony|jason|andrew|brian|christopher|eric|roger|steffan|ryan|thomas|william|liam|david|mark|james|george|daniel|rishi|aaron|arthur|fred|male)\b/i;

/** Sounds natural: Edge neural voices, Chrome's Google voices, or Apple's enhanced/premium voices. */
export function isNaturalVoice(v: Pick<VoiceLike, "name">) {
  return /(natural|neural|premium|enhanced)/i.test(v.name) || /^google\s/i.test(v.name);
}

function quality(v: VoiceLike) {
  if (/(natural|neural)/i.test(v.name)) return 10; // Edge neural voices
  if (/(premium|enhanced)/i.test(v.name)) return 8; // Safari / macOS high-quality voices
  if (/^google\s/i.test(v.name)) return 7; // Chrome's online voices
  if (!v.localService) return 4; // other online voices
  return 0; // basic system voices
}

export function pickVoice<V extends VoiceLike>(voices: V[], lang: string, gender: VoiceGender): V | null {
  const norm = (l: string) => l.replace("_", "-").toLowerCase();
  const want = norm(lang);
  const base = want.split("-")[0];
  const score = (v: V) =>
    quality(v) +
    (norm(v.lang) === want ? 2 : 0) + // prefer the exact region (en-IN over en-GB) when quality is equal
    (MALE.test(v.name) === (gender === "male") ? 3 : 0) +
    (/multilingual/i.test(v.name) ? -1 : 0); // keep the regional accent
  const pool = voices.filter((v) => norm(v.lang).split("-")[0] === base);
  return [...pool].sort((a, b) => score(b) - score(a))[0] ?? null;
}
