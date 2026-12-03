// Text helpers for speaking replies aloud.

/** Splits text into sentence-sized pieces (max ~220 characters) for smooth, uninterrupted speech. */
export function splitForSpeech(text: string): string[] {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?।]+[.!?।]*\s*/g) ?? [text];
  const parts: string[] = [];
  for (const s of sentences) {
    const last = parts.at(-1);
    if (last && last.length + s.length <= 220) parts[parts.length - 1] = last + s;
    else if (s.length <= 220) parts.push(s);
    else parts.push(...(s.match(/.{1,200}(\s|$)/g) ?? [s]));
  }
  return parts.map((p) => p.trim()).filter(Boolean);
}
