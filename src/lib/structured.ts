// Server-only: ask an AI for a JSON answer that matches a schema.
// Claude Haiku 5.5 (structured outputs: the answer always matches the schema) when ANTHROPIC_API_KEY is set,
// otherwise Groq in JSON mode, validated with the same schema.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { llmChat, parseJsonLoose } from "./llm";

const MODEL = process.env.CLAUDE_TEXT_MODEL?.trim() || "claude-haiku-5-5";
let client: Anthropic | null = null;

export const claudeReady = () => !!process.env.ANTHROPIC_API_KEY?.trim();

export async function structuredJson<S extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: S;
  /** Short description of the JSON shape, for the Groq fallback (Claude gets the schema itself). */
  shape: string;
  effort?: "low" | "medium";
  maxTokens?: number;
}): Promise<z.infer<S>> {
  if (claudeReady()) {
    client ??= new Anthropic();
    try {
      const res = await client.messages.parse({
        model: MODEL,
        max_tokens: opts.maxTokens ?? 8000,
        system: opts.system,
        messages: [{ role: "user", content: opts.user }],
        output_config: { effort: opts.effort ?? "low", format: zodOutputFormat(opts.schema) },
      });
      if (res.stop_reason === "refusal") throw new Error("The AI declined to answer this one.");
      if (!res.parsed_output) throw new Error("The AI's answer was incomplete. Please try again.");
      return res.parsed_output as z.infer<S>;
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) throw new Error("Claude rejected the API key. Check ANTHROPIC_API_KEY in .env.local.");
      if (err instanceof Anthropic.RateLimitError) throw new Error("Claude is busy right now. Please try again in a few seconds.");
      if (err instanceof Anthropic.APIError) throw new Error(`Claude API error ${err.status ?? ""}: ${err.message}`);
      throw err;
    }
  }
  const raw = await llmChat(
    [
      { role: "system", content: `${opts.system}\nReturn ONLY a JSON object with this shape: ${opts.shape}` },
      { role: "user", content: opts.user },
    ],
    { json: true, maxTokens: Math.min(opts.maxTokens ?? 1600, 2000), temperature: 0.3 },
  );
  const parsed = opts.schema.safeParse(parseJsonLoose(raw));
  if (!parsed.success) throw new Error("The AI returned an unexpected answer. Please try again.");
  return parsed.data;
}
