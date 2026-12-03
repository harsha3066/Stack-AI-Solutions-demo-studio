// Server-only: the agent's opening line in the caller's language.
import { greetingFor } from "./agent";
import { llmChat } from "./llm";
import { LANGUAGES, type Scenario } from "./scenarios";

const greetingCache = new Map<string, string>();

/** Letters of each language's own script, to check that a translation really is in that language. */
const SCRIPT: Record<string, RegExp> = {
  Hindi: /[ऀ-ॿ]/g,
  Telugu: /[ఀ-౿]/g,
  Tamil: /[஀-௿]/g,
};

function looksTranslated(text: string, english: string, language: string) {
  const script = SCRIPT[language];
  if (!script) return text.trim().length > 0;
  const native = text.match(script)?.length ?? 0;
  // Mostly in the target script, and not cut short (translations are rarely under half the English length).
  return native >= 10 && native / text.replace(/\s/g, "").length > 0.5 && text.length >= english.length * 0.5;
}

/**
 * The opening line in the caller's language. Greetings are written in English, so for Hindi, Telugu or Tamil
 * the AI translates them once (cached per scenario, language and customer name). Falls back to English.
 */
export async function localizedGreeting(scenario: Scenario, language?: string, customer?: string): Promise<string> {
  const english = greetingFor(scenario, customer);
  const lang = LANGUAGES.find((l) => l.code === language);
  if (!lang || lang.name === "English") return english;
  const key = `${scenario.id}|${lang.code}|${customer ?? ""}`;
  const cached = greetingCache.get(key);
  if (cached) return cached;

  for (let attempt = 0; attempt < 2; attempt++) {
    const translated = (
      await llmChat(
        [
          {
            role: "system",
            content: `You are a professional translator. Translate the English greeting the user sends into natural, polite spoken ${lang.name}, the way a friendly native ${lang.name}-speaking customer-service agent in India would say it on the phone.
Rules: write the whole sentence in ${lang.name} script (never leave it in English); write names and brand names in ${lang.name} script too, spelled by sound so they are pronounced exactly like the English name (no hyphens); keep numbers and times; keep the full meaning, including the question at the end.
Reply with the ${lang.name} translation only, no quotes, notes or English.${attempt ? `\nYour previous answer was not fully in ${lang.name} script. Translate every word.` : ""}`,
          },
          { role: "user", content: english },
        ],
        // Reasoning tokens count toward max_tokens on gpt-oss, so leave plenty of room for the answer.
        { maxTokens: 1500, temperature: 0.2, reasoning: "low" },
      )
    )
      .replace(/^["“]|["”]$/g, "")
      .trim();
    if (looksTranslated(translated, english, lang.name)) {
      greetingCache.set(key, translated);
      return translated;
    }
  }
  return english;
}
