// Server-only: Claude as the chat engine for WhatsApp, Voice Chat and Call Agents (and anything else that calls
// llmChat / llmChatParts / llmChatWithTools in llm.ts while ANTHROPIC_API_KEY is set).
//
// It takes the same OpenAI-style messages the rest of the app uses and converts them:
//   - system messages (anywhere) -> Claude's top-level system prompt
//   - image_url parts (data URLs) -> Claude image blocks
//   - function tools -> Claude tools, run in a manual tool loop (weather, news, company info)
// Groq stays as a backup: errors that mean "busy / unreachable" are marked `fallback` so llm.ts can retry on Groq.

import Anthropic from "@anthropic-ai/sdk";

export const CLAUDE_CHAT_MODEL = process.env.CLAUDE_CHAT_MODEL?.trim() || "claude-haiku-5-5";
export const claudeChatReady = () => !!process.env.ANTHROPIC_API_KEY?.trim();

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

type InMessage = Record<string, unknown>;
type ToolSpec = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };
export type ClaudeOptions = { maxTokens?: number; reasoning?: "low" | "medium"; json?: boolean };

/** Errors worth retrying on another provider (busy, overloaded, network); not bad requests or bad keys. */
function markFallback(err: unknown): Error {
  const e = err instanceof Error ? err : new Error(String(err));
  const retryable =
    err instanceof Anthropic.RateLimitError ||
    err instanceof Anthropic.InternalServerError ||
    err instanceof Anthropic.APIConnectionError ||
    (err instanceof Anthropic.APIError && (err.status === 529 || err.status === 503));
  if (err instanceof Anthropic.AuthenticationError) return new Error("Claude rejected the API key. Check ANTHROPIC_API_KEY in .env.local.");
  return Object.assign(e, { fallback: retryable });
}

function toImageBlock(url: string): Anthropic.ImageBlockParam | null {
  const m = url.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/);
  if (!m) return null;
  return { type: "image", source: { type: "base64", media_type: m[1] as "image/png" | "image/jpeg" | "image/webp" | "image/gif", data: m[2] } };
}

function toContent(content: unknown): string | Anthropic.ContentBlockParam[] {
  if (typeof content === "string") return content.trim() || "(no text)";
  if (!Array.isArray(content)) return "(no text)";
  const blocks: Anthropic.ContentBlockParam[] = [];
  for (const part of content as { type?: string; text?: string; image_url?: { url?: string } }[]) {
    if (part?.type === "text" && part.text?.trim()) blocks.push({ type: "text", text: part.text });
    else if (part?.type === "image_url" && part.image_url?.url) {
      const img = toImageBlock(part.image_url.url);
      if (img) blocks.push(img);
    }
  }
  // Claude reads images first, then the question.
  blocks.sort((a, b) => (a.type === "image" ? 0 : 1) - (b.type === "image" ? 0 : 1));
  return blocks.length ? blocks : "(no text)";
}

/** OpenAI-style messages -> Claude system prompt + messages (first message is always from the user). */
function convert(messages: InMessage[]) {
  const system: string[] = [];
  const out: Anthropic.MessageParam[] = [];
  for (const m of messages) {
    if (m.role === "system") {
      if (typeof m.content === "string" && m.content.trim()) system.push(m.content);
    } else if (m.role === "user" || m.role === "assistant") {
      out.push({ role: m.role, content: toContent(m.content) });
    }
  }
  if (out[0]?.role !== "user") out.unshift({ role: "user", content: "(The conversation starts.)" });
  return { system: system.join("\n\n"), messages: out };
}

function textOf(msg: Anthropic.Message) {
  return msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

/**
 * One Claude reply, with optional tools (run in a loop, up to 3 rounds).
 * Thinking stays on (it can't be turned off on Haiku 5.5); effort "low" keeps chat and voice fast.
 */
export async function claudeComplete(
  messages: InMessage[],
  opts: ClaudeOptions = {},
  tools?: ToolSpec[],
  runTool?: (name: string, args: string) => Promise<string>,
): Promise<{ reply: string; toolsUsed: string[] }> {
  const { system, messages: convo } = convert(messages);
  const claudeTools: Anthropic.Tool[] | undefined = tools?.map((t) => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters as Anthropic.Tool.InputSchema,
  }));
  const toolsUsed: string[] = [];
  const params = {
    model: CLAUDE_CHAT_MODEL,
    // Thinking tokens count towards max_tokens, so leave room above the short replies the prompts ask for.
    max_tokens: Math.max(3000, (opts.maxTokens ?? 1024) * 3),
    output_config: { effort: opts.reasoning ?? "low" },
    ...(system ? { system: opts.json ? `${system}\n\nReply with the JSON object only.` : system } : {}),
  } as const;
  try {
    for (let round = 0; round < 4; round++) {
      const res = await anthropic().messages.create({
        ...params,
        messages: convo,
        ...(claudeTools?.length && round < 3 ? { tools: claudeTools } : {}),
      });
      if (res.stop_reason === "refusal") return { reply: "Sorry, I can't help with that one. Is there anything else I can do for you?", toolsUsed };
      const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (res.stop_reason !== "tool_use" || !calls.length || !runTool) return { reply: textOf(res), toolsUsed };
      convo.push({ role: "assistant", content: res.content });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const call of calls) {
        toolsUsed.push(call.name);
        results.push({ type: "tool_result", tool_use_id: call.id, content: await runTool(call.name, JSON.stringify(call.input ?? {})) });
      }
      convo.push({ role: "user", content: results }); // all results in one message
    }
    return { reply: "", toolsUsed };
  } catch (err) {
    throw markFallback(err);
  }
}
