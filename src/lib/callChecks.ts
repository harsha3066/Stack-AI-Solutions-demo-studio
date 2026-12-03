// Deterministic checks for details callers give on voice calls, so the agent never confirms a wrong one.
// Speech-to-text can drop or mishear a digit; the LLM may not count digits reliably. These checks do,
// and tell the agent exactly what was heard.

const WORD_DIGITS: Record<string, string> = {
  zero: "0", oh: "0", o: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
  // Hindi (Latin and Devanagari spellings)
  shunya: "0", ek: "1", do: "2", teen: "3", char: "4", chaar: "4", paanch: "5", panch: "5", chhe: "6", che: "6", saat: "7", aath: "8", nau: "9",
  "शून्य": "0", "एक": "1", "दो": "2", "तीन": "3", "चार": "4", "पांच": "5", "पाँच": "5", "छह": "6", "छः": "6", "सात": "7", "आठ": "8", "नौ": "9",
};
const REPEAT: Record<string, number> = { double: 2, triple: 3 };

/** Turns "nine eight double four" or "९८४४" into "9844"; other text is kept as it is. */
function toAsciiDigits(text: string) {
  return text.replace(/\p{Nd}/gu, (d) => {
    const n = Number.parseInt(d, 10);
    if (!Number.isNaN(n)) return String(n);
    // Devanagari, Telugu, Tamil… digit blocks: the value is the code point offset from the block's zero.
    const code = d.codePointAt(0)!;
    for (const zero of [0x0966, 0x0c66, 0x0be6, 0x09e6, 0x0ae6, 0x0a66, 0x0ce6, 0x0d66]) if (code >= zero && code <= zero + 9) return String(code - zero);
    return d;
  });
}

/** Digit sequences in the text, allowing spaces, dashes, dots and spoken digit words between them. */
export function digitRuns(text: string): string[] {
  const tokens = toAsciiDigits(text)
    .toLowerCase()
    .replace(/[(),.:;!?]/g, " ")
    .split(/[\s\-–]+/)
    .filter(Boolean);
  const runs: string[] = [];
  let cur = "";
  let repeat = 1;
  for (const t of tokens) {
    if (/^\+?\d+$/.test(t)) {
      cur += t.replace("+", "").repeat(repeat);
      repeat = 1;
    } else if (WORD_DIGITS[t] !== undefined) {
      cur += WORD_DIGITS[t].repeat(repeat);
      repeat = 1;
    } else if (REPEAT[t]) {
      repeat = REPEAT[t];
    } else {
      if (cur) runs.push(cur);
      cur = "";
      repeat = 1;
    }
  }
  if (cur) runs.push(cur);
  return runs;
}

const PHONE_WORDS = /\b(phone|mobile|cell|contact|whats ?app|sms|text (me|it)|message me|call ?back|call (me|on|at)|can call|reach (you|me)|registered number|my number|your number|number is|number to)\b|फ़ोन|फोन|मोबाइल|नंबर|ఫోన్|నంబర్|தொலைபேசி|எண்/i;
const OTHER_IDS = /\b(order|ticket|booking|pnr|account|card|policy|reference|ref|invoice|flight|pin ?code|room|seat|id)\b/i;

export type PhoneResult = { digits: string; valid: boolean; problem?: string };

/** Normalises and validates an Indian phone number (10-digit mobile, or landline with STD code). */
export function checkIndianPhone(raw: string): PhoneResult {
  let d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 13 && d.startsWith("091")) d = d.slice(3);
  const landline = d.length === 11 && d.startsWith("0");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10) return { digits: d, valid: false, problem: `${d.length} digits (a phone number needs 10)` };
  if (!landline && !/^[6-9]/.test(d)) return { digits: d, valid: false, problem: "Indian mobile numbers start with 6, 7, 8 or 9" };
  return { digits: d, valid: true };
}

const spaced = (d: string) => d.split("").join(" ");
const grouped = (d: string) => (d.length === 10 ? `${spaced(d.slice(0, 5))}, ${spaced(d.slice(5))}` : spaced(d));

/**
 * When the caller is giving a phone number, returns an instruction for the agent describing exactly what was heard
 * (incomplete -> ask again; valid -> read back and confirm). Null when no phone number is involved.
 */
export function phoneNumberNote(lastUser: string, lastAssistant: string): string | null {
  // The agent asked for a phone number (even "your mobile number to confirm the booking").
  const asked = /\b(phone|mobile|contact|whats ?app)\b|फ़ोन|फोन|मोबाइल|ఫోన్|மொபைல்/i.test(lastAssistant);
  // A run of 8-11 digits starting with 6-9 looks like a mobile number whatever words come with it.
  const looksLikeMobile = digitRuns(lastUser).some((r) => r.length >= 8 && r.length <= 11 && /^[6-9]/.test(r));
  const mentioned = PHONE_WORDS.test(lastUser) || (looksLikeMobile && !OTHER_IDS.test(lastUser));
  if (!asked && !mentioned) return null;
  // Which digit runs count as a phone-number attempt? Times ("4:30"), card endings ("4821"), quantities and
  // short IDs don't. A run of 6+ digits does; a 5-digit run only when the reply is just digits (half a number,
  // the caller paused). With an ID word in the same message ("reference", "order"), only 7+ digit runs count.
  const otherId = OTHER_IDS.test(lastUser.replace(PHONE_WORDS, ""));
  const wordsBesideDigits = lastUser.replace(/[\d\s,.\-+]/g, "").replace(/\b(it'?s|is|my|number|the|and|uh|um|ok|okay|yes|sorry)\b/gi, "").trim();
  const minLen = otherId ? 7 : asked && !wordsBesideDigits ? 5 : 6;
  const runs = digitRuns(lastUser).filter((r) => r.length >= Math.min(minLen, 5));
  if (!runs.length || !runs.some((r) => r.length >= minLen) && runs.join("").length < minLen) return null;
  // The number is usually the longest run; also join runs split by a stray word ("98480 and 12345").
  const joined = runs.join("");
  const candidate = runs.reduce((a, b) => (b.length > a.length ? b : a));
  const best = checkIndianPhone(joined).valid ? joined : candidate;
  const res = checkIndianPhone(best);
  if (res.valid) {
    return `Phone number check (automatic): the caller's number came through complete as ${res.digits}. Just note it and carry on naturally; don't ask them to confirm it now. If you mention it later in your recap, write it as "${grouped(res.digits)}".`;
  }
  return `Phone number check (automatic; trust it over your own reading): the phone number came through as "${spaced(res.digits)}" (${res.problem}), so a digit was probably missed. Don't book or save it yet. In a casual, friendly way, ask them to say the number once more, for example "Sorry, I think I missed a digit there. Could you say your number once more?" Don't mention digit counts or rules.`;
}

/** For call summaries: marks a phone field that isn't a valid Indian number. */
export function annotatePhoneField(value: string): string {
  if (!/\d/.test(value) || /unknown/i.test(value)) return value;
  const runs = digitRuns(value);
  const res = checkIndianPhone(runs.join(""));
  return res.valid ? `${res.digits.slice(0, 5)} ${res.digits.slice(5)}` : `${value} ⚠ incomplete (${res.problem})`;
}
