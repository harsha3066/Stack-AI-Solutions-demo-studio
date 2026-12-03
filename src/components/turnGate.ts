// Decides whether a finished speech turn really came from the client (the person talking to the agent),
// or should be ignored: background voices (TV, people across the room), noise transcribed as words,
// or filler sounds. Pure logic, no browser APIs, so it can be tested on its own.
//
// How it works:
//  - Loudness: the client sits close to the mic, so their voice is much louder than a TV or a conversation
//    across the room. The gate learns the client's level from accepted turns (it follows the loudest voice)
//    and ignores turns far quieter than that.
//  - Words: turns with no letters, only filler sounds ("um", "hmm"), sound tags ("[music]"),
//    or very low recognition confidence are ignored.

export type GateWord = { text?: string; confidence?: number };
export type GateDecision = { accept: boolean; reason?: "background" | "too-quiet" | "filler" | "low-confidence"; level: number };

const FILLER = /^(u+h+|u+m+|h+m+|m+|a+h+|o+h+|e+r+m*|huh|uh-huh|mm-hmm|hm+|ha+|ah+)$/i;

export const GATE = {
  /** A turn quieter than this share of the client's voice level is treated as background. */
  backgroundRatio: 0.35,
  /** Below this absolute level (RMS of 16-bit PCM scaled to 0..1) nothing counts as the client. */
  minLevel: 0.004,
  /** Average word confidence needed for very short turns (1-2 words). */
  minShortConfidence: 0.6,
  /** Average word confidence needed for any turn. */
  minConfidence: 0.4,
};

/** 90th-percentile loudness of the audio frames that belong to a turn (ignores the quiet gaps between words). */
export function turnLevel(frameLevels: number[]): number {
  if (!frameLevels.length) return 0;
  const sorted = [...frameLevels].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))];
}

export function isFillerOnly(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ") // [music], (laughs)
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  return words.length === 0 || words.every((w) => FILLER.test(w));
}

export function averageConfidence(words: GateWord[] | undefined): number | null {
  const scored = (words ?? []).filter((w) => typeof w.confidence === "number");
  if (!scored.length) return null;
  return scored.reduce((s, w) => s + (w.confidence as number), 0) / scored.length;
}

export class TurnGate {
  /** Learned loudness of the client's voice (null until the first accepted turn). */
  clientLevel: number | null = null;

  reset() {
    this.clientLevel = null;
  }

  check(text: string, words: GateWord[] | undefined, level: number): GateDecision {
    if (isFillerOnly(text)) return { accept: false, reason: "filler", level };
    const conf = averageConfidence(words);
    const wordCount = text.trim().split(/\s+/).length;
    if (conf !== null && (conf < GATE.minConfidence || (wordCount <= 2 && conf < GATE.minShortConfidence))) {
      return { accept: false, reason: "low-confidence", level };
    }
    if (level > 0 && level < GATE.minLevel) return { accept: false, reason: "too-quiet", level };
    if (this.clientLevel !== null && level > 0 && level < this.clientLevel * GATE.backgroundRatio) {
      return { accept: false, reason: "background", level };
    }
    // Learn the client's level: jump up to a louder voice at once, drift down slowly.
    if (level > 0) this.clientLevel = this.clientLevel === null || level > this.clientLevel ? level : this.clientLevel * 0.85 + level * 0.15;
    return { accept: true, level };
  }

  /** Should live words interrupt the agent? Needs several words at (close to) the client's own loudness. */
  allowsBargeIn(text: string, recentLevel: number): boolean {
    if (text.trim().split(/\s+/).length < 2 || isFillerOnly(text)) return false;
    return this.clientLevel === null ? recentLevel >= GATE.minLevel * 3 : recentLevel >= this.clientLevel * 0.6;
  }
}
