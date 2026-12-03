// Server-only: the "brain" of the sandwich voice agent (speech-to-text -> LLM -> text-to-speech).
// Claude Haiku 5.5 streams the reply token by token so the browser can start speaking the first
// sentence while the rest is still being written.
//
// Knowledge base: the same persona, industry data and Stack AI facts as the other demos
// (scenarios.ts, industryKnowledge.ts, companyKnowledge.ts). There are no tool calls in this
// channel (they add a round trip), so the full company knowledge goes in the system prompt instead,
// marked for prompt caching so repeat turns are cheaper and faster.

import Anthropic from "@anthropic-ai/sdk";
import { buildSystemPrompt } from "./agent";
import { COMPANY_SECTIONS } from "./companyKnowledge";
import { ALL_PROJECTS } from "./industryKnowledge";
import type { Scenario } from "./scenarios";

export const VOICE_MODEL = process.env.CLAUDE_VOICE_MODEL?.trim() || "claude-haiku-5-5";

let client: Anthropic | null = null;
function anthropic() {
  // Reads ANTHROPIC_API_KEY from the environment (.env.local).
  client ??= new Anthropic();
  return client;
}

export function claudeConfigured() {
  return !!(process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_AUTH_TOKEN?.trim());
}

/** Stable knowledge block (identical on every request, so it can be cached). */
function knowledgeBlock(scenario: Scenario) {
  const parts = [
    "Knowledge base (official facts; answer only from these and the persona instructions below):",
    "What Stack AI Solutions has built in each industry (from its website):",
    ALL_PROJECTS,
  ];
  if (scenario.aboutCompany) {
    parts.push("Stack AI Solutions, full website facts:");
    for (const [topic, text] of Object.entries(COMPANY_SECTIONS)) parts.push(`## ${topic}\n${text}`);
  }
  return parts.join("\n\n");
}

const VOICE_RULES = `This is a live voice conversation: speech-to-text (AssemblyAI) turns the caller's speech into text, and your reply is read aloud by text-to-speech.
- Speak naturally in 1 to 3 short sentences (under 45 words). No markdown, bullet points, emojis, URLs or lists.
- The transcript can contain small recognition mistakes; use the most sensible meaning, and ask briefly if something is unclear.
- You cannot look anything up in this channel: answer from the knowledge base and persona above. Never invent facts, prices or bookings beyond them.
- Say numbers the way people speak them (for example "eleven thirty" for 11:30, "eighteen thousand rupees").`;

export type VoiceTurn = { role: "user" | "assistant"; content: string };

/**
 * Streams Claude's reply as plain text chunks. `onText` receives each delta as it arrives.
 * Returns the full reply and token usage.
 */
export async function streamVoiceReply(
  input: { scenario: Scenario; language?: string; customer?: string; messages: VoiceTurn[] },
  onText: (delta: string) => void,
  signal?: AbortSignal,
) {
  // The API expects the conversation to start with a user turn; the agent's spoken greeting comes first here.
  const messages: Anthropic.MessageParam[] = input.messages.map((m) => ({ role: m.role, content: m.content }));
  if (messages[0]?.role === "assistant") messages.unshift({ role: "user", content: "(The caller connects.)" });
  if (!messages.length || messages.at(-1)?.role !== "user") throw new Error("The last message must be the caller's.");

  const stream = anthropic().messages.stream(
    {
      model: VOICE_MODEL,
      max_tokens: 4000, // short spoken replies; leaves room for the model's brief thinking
      output_config: { effort: "low" }, // fastest replies for live voice
      system: [
        // Stable and large: cached across turns and callers of the same assistant.
        { type: "text", text: knowledgeBlock(input.scenario), cache_control: { type: "ephemeral" } },
        // Persona, language rules and today's date (changes, so it goes after the cached block).
        {
          type: "text",
          text: `${buildSystemPrompt({ scenario: input.scenario, language: input.language, customer: input.customer })}\n\n${VOICE_RULES}`,
        },
      ],
      messages,
    },
    { signal },
  );

  stream.on("text", (delta) => onText(delta));
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") {
    const sorry = " I'm sorry, I can't help with that. Is there anything else I can do for you?";
    onText(sorry);
  }
  const reply = final.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  return { reply, usage: final.usage, stopReason: final.stop_reason };
}

/** A friendly message for the browser from an SDK error (typed checks, most specific first). */
export function describeClaudeError(err: unknown): { status: number; message: string } {
  if (err instanceof Anthropic.AuthenticationError) {
    return { status: 401, message: "Claude rejected the API key. Check ANTHROPIC_API_KEY in .env.local." };
  }
  if (err instanceof Anthropic.NotFoundError) {
    return { status: 404, message: `Claude model "${VOICE_MODEL}" isn't available on this account. Set CLAUDE_VOICE_MODEL in .env.local.` };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { status: 429, message: "Claude is getting a lot of requests right now. Please try again in a few seconds." };
  }
  if (err instanceof Anthropic.BadRequestError) {
    return { status: 400, message: `Claude couldn't process the request: ${err.message}` };
  }
  if (err instanceof Anthropic.APIError) {
    return { status: err.status ?? 502, message: `Claude API error ${err.status ?? ""}: ${err.message}` };
  }
  return { status: 502, message: err instanceof Error ? err.message : String(err) };
}
