// Shared email helpers: tone and length options, and how an email is shown to the AI.

export type Email = { id: string; from: string; to?: string; subject: string; date?: string; body: string };

/** Tone and length options shown in the app. */
export const TONES = {
  formal: "polite and formal, professional business English",
  friendly: "warm and friendly, but still professional",
  informal: "casual and relaxed, like writing to a colleague you know well",
  firm: "polite but firm and clear, no apologies, sets boundaries",
  apologetic: "sincerely apologetic and reassuring, takes responsibility",
  enthusiastic: "positive and enthusiastic",
} as const;
export const LENGTHS = {
  short: "short: 2 to 4 sentences",
  medium: "medium: one or two short paragraphs",
  detailed: "detailed: several paragraphs that cover every point, with clear structure",
} as const;
export type Tone = keyof typeof TONES;
export type Length = keyof typeof LENGTHS;
export const tone = (t?: string) => TONES[(t as Tone) in TONES ? (t as Tone) : "formal"];
export const length = (l?: string) => LENGTHS[(l as Length) in LENGTHS ? (l as Length) : "medium"];

export function asText(e: Email, bodyLimit = 12_000) {
  return [`From: ${e.from}`, e.to ? `To: ${e.to}` : "", e.date ? `Date: ${e.date}` : "", `Subject: ${e.subject}`, "", e.body.slice(0, bodyLimit)]
    .filter((l, i) => l || i === 4)
    .join("\n");
}

export const SIGN_OFF = (me?: string) =>
  me ? `Sign the email as "${me}".` : `End with a sign-off like "Best regards," followed by a new line and "[Your name]".`;

