// Decides whether a finished speech turn really came from the client (the person talking to the agent),
// or should be ignored: background voices (TV, people across the room), noise transcribed as words,
// or filler sounds. Pure logic, no browser APIs, so it can be tested on its own.
//
// How it works:
//  - Loudness: the client sits close to the mic, so their voice is much louder than a TV or a conversation
//    across the room. The gate learns the client's level from their recent turns (the median of the last few,
//    so one loud laugh, cough or echo doesn't raise the bar) and ignores turns far quieter than that.
//    A turn that is clearly loud (someone right at the mic) is never treated as background.
//  - Words: turns with no letters, only filler sounds ("um", "hmm"), sound tags ("[music]"),
//    or very low recognition confidence are ignored.

export type GateWord = { text?: string; confidence?: number };
export type GateDecision = { accept: boolean; reason?: "background" | "too-quiet" | "filler" | "low-confidence"; level: number };

const FILLER = /^(u+h+|u+m+|h+m+|m+|a+h+|o+h+|e+r+m*|huh|uh-huh|mm-hmm|hm+|ha+|ah+)$/i;

export const GATE = {
  /** A turn quieter than this share of the client's usual voice level is treated as background (a TV across the
   *  room measured 0.2-0.33 of a normal voice in the bench). */
  backgroundRatio: 0.35,
  /** At or above this level the speaker is right at the mic: never background. */
  nearLevel: 0.06,
  /** Below this absolute level (RMS of 16-bit PCM scaled to 0..1) nothing counts as the client. */
  minLevel: 0.004,
  /** Average word confidence needed for very short turns (1-2 words), e.g. "yes", "okay", "Tuesday". */
  minShortConfidence: 0.45,
  /** Average word confidence needed for any turn. */
  minConfidence: 0.3,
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
  private recent: number[] = []; // levels of the last few accepted turns

  reset() {
    this.clientLevel = null;
    this.recent = [];
  }

  /** Far quieter than the client's own voice (and not loud in itself): a TV or people across the room. */
  isBackground(level: number): boolean {
    return this.clientLevel !== null && level > 0 && level < GATE.nearLevel && level < this.clientLevel * GATE.backgroundRatio;
  }

  private learn(level: number) {
    if (level <= 0) return;
    // One loud moment (a laugh, a shout) raises the bar only a little: each turn counts at most 1.3x the current level.
    const capped = this.clientLevel === null ? level : Math.min(level, this.clientLevel * 1.3);
    this.recent = [...this.recent, capped].slice(-5);
    const sorted = [...this.recent].sort((a, b) => a - b);
    this.clientLevel = sorted[Math.floor(sorted.length / 2)]; // median of the last few turns: the client's usual voice
  }

  check(text: string, words: GateWord[] | undefined, level: number): GateDecision {
    if (isFillerOnly(text)) return { accept: false, reason: "filler", level };
    const conf = averageConfidence(words);
    const wordCount = text.trim().split(/\s+/).length;
    if (conf !== null && (conf < GATE.minConfidence || (wordCount <= 2 && conf < GATE.minShortConfidence))) {
      return { accept: false, reason: "low-confidence", level };
    }
    if (level > 0 && level < GATE.minLevel) return { accept: false, reason: "too-quiet", level };
    if (this.isBackground(level)) return { accept: false, reason: "background", level };
    this.learn(level);
    return { accept: true, level };
  }

  /** Should live words interrupt the agent? Needs several words at (close to) the client's own loudness. */
  allowsBargeIn(text: string, recentLevel: number): boolean {
    if (text.trim().split(/\s+/).length < 2 || isFillerOnly(text)) return false;
    return this.clientLevel === null ? recentLevel >= GATE.minLevel * 3 : recentLevel >= this.clientLevel * 0.6;
  }
}
