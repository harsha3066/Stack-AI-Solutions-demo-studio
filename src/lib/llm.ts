// Server-only helper that talks to any OpenAI-compatible chat API.
// Pick a provider by setting env vars in .env.local (see .env.example):
//   GROQ_API_KEY      -> Groq (free tier, very fast; best for voice)
//   GEMINI_API_KEY    -> Google Gemini (free tier)
//   LLM_BASE_URL      -> anything OpenAI-compatible (Ollama, OpenAI, OpenRouter, Anthropic...)
// Every reply comes from the model; with no key the API returns a clear "AI is not connected" error.
//
// When ANTHROPIC_API_KEY is set, chat (WhatsApp, Voice Chat, Call Agents, summaries, translations) runs on
// Claude (see claudeLlm.ts). Groq is then only a backup, used automatically if Claude is busy or unreachable.

import { claudeChatReady, claudeComplete, CLAUDE_CHAT_MODEL } from "./claudeLlm";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type LlmConfig = { name: string; baseUrl: string; apiKey: string; model: string };

export function getLlmConfig(): LlmConfig | null {
  const env = process.env;
  const model = env.LLM_MODEL?.trim();
  if (env.LLM_BASE_URL?.trim()) {
    return {
      name: "Custom",
      baseUrl: env.LLM_BASE_URL.trim().replace(/\/$/, ""),
      apiKey: env.LLM_API_KEY?.trim() ?? "",
      model: model || "llama3.2",
    };
  }
  if (env.GROQ_API_KEY?.trim()) {
    return {
      name: "Groq",
      baseUrl: "https://api.groq.com/openai/v1",
      apiKey: env.GROQ_API_KEY.trim(),
      model: model || "openai/gpt-oss-120b",
    };
  }
  if (env.GEMINI_API_KEY?.trim()) {
    return {
      name: "Gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      apiKey: env.GEMINI_API_KEY.trim(),
      model: model || "gemini-flash-latest",
    };
  }
  return null;
}

type ModelOptions = {
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
  reasoning?: "low" | "medium";
  /** Use exactly these models (in order) instead of the default chain, e.g. a vision model for photos. */
  models?: string[];
};
export type ApiMessage = Record<string, unknown>;
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

/**
 * Free tiers have per-minute token limits per model. On a 429 we move to the next model, which has
 * its own limit. Override with LLM_FALLBACK_MODELS (comma-separated).
 */
function fallbackModels(cfg: LlmConfig): string[] {
  const fromEnv = (process.env.LLM_FALLBACK_MODELS ?? process.env.LLM_FALLBACK_MODEL)?.trim();
  if (fromEnv) return fromEnv.split(",").map((m) => m.trim()).filter(Boolean);
  if (cfg.name === "Groq") return ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"].filter((m) => m !== cfg.model);
  return [];
}

async function callModel(messages: ApiMessage[], opts: ModelOptions, tools?: unknown[]) {
  const cfg = getLlmConfig();
  if (!cfg) throw new Error("NO_LLM");
  const chain = opts.models?.length ? opts.models : [cfg.model, ...fallbackModels(cfg)];
  let lastError: Error | null = null;
  let shortestWait = Infinity;
  for (const model of chain) {
    try {
      return await requestModel({ ...cfg, model }, messages, opts, tools);
    } catch (err) {
      lastError = err as Error;
      const wait = (err as Error & { retryAfter?: number }).retryAfter;
      if (wait === undefined) throw err; // not a rate limit
      shortestWait = Math.min(shortestWait, wait);
    }
  }
  // Every model is rate limited: wait for the main one (up to ~20 s, the chat shows "typing…") and retry once.
  if (shortestWait <= 20) {
    await new Promise((r) => setTimeout(r, shortestWait * 1000 + 300));
    for (const model of chain) {
      try {
        return await requestModel({ ...cfg, model }, messages, opts, tools);
      } catch (err) {
        lastError = err as Error;
        if ((err as Error & { retryAfter?: number }).retryAfter === undefined) throw err;
      }
    }
  }
  throw lastError ?? new Error("The AI service is busy. Please try again in a few seconds.");
}

async function requestModel(cfg: LlmConfig, messages: ApiMessage[], opts: ModelOptions, tools?: unknown[]) {
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: cfg.model,
      messages,
      temperature: opts.temperature ?? 0.6,
      max_tokens: opts.maxTokens ?? 1024,
      // gpt-oss models "think" before answering; keep that short so voice replies stay fast.
      ...(cfg.name === "Groq" && cfg.model.includes("gpt-oss") ? { reasoning_effort: opts.reasoning ?? "low" } : {}),
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      ...(tools?.length ? { tools, tool_choice: "auto" } : {}),
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const text = await res.text();
    // 413 "request too large" on free tiers counts the reply budget too: retry once with a smaller one.
    if (res.status === 413 && (opts.maxTokens ?? 1024) > 450) {
      return requestModel(cfg, messages, { ...opts, maxTokens: 450 }, tools);
    }
    // Smaller fallback models sometimes send a malformed tool call: let the next model in the chain try.
    if (res.status === 400 && /tool call validation failed|tool_use_failed|failed to call a function/i.test(text)) {
      throw Object.assign(new Error(`${cfg.model} sent an invalid tool call`), { retryAfter: 0 });
    }
    if (res.status === 429) {
      const seconds = Number(text.match(/try again in ([\d.]+)s/)?.[1] ?? res.headers.get("retry-after") ?? 5);
      throw Object.assign(new Error("The AI is getting a lot of messages right now. Please try again in a few seconds."), {
        retryAfter: Number.isFinite(seconds) ? seconds : 5,
      });
    }
    throw new Error(`${cfg.name} (${cfg.model}) returned ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  return (data?.choices?.[0]?.message ?? {}) as { content?: string | null; tool_calls?: ToolCall[] };
}

/** Claude first; Groq (or another configured provider) only if Claude is busy or unreachable. */
async function withBackup<T>(claude: () => Promise<T>, other: () => Promise<T>): Promise<T> {
  if (!claudeChatReady()) return other();
  try {
    return await claude();
  } catch (err) {
    if ((err as { fallback?: boolean }).fallback && getLlmConfig()) {
      console.warn("[llm] Claude unavailable, using backup:", (err as Error).message);
      return other();
    }
    throw err;
  }
}

/** Some reasoning models wrap their thinking in <think> tags; never show that to a client. */
const clean = (content?: string | null) => (content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();

export async function llmChat(messages: ChatMessage[], opts: ModelOptions = {}): Promise<string> {
  return withBackup(
    async () => clean((await claudeComplete(messages, opts)).reply),
    async () => clean((await callModel(messages, opts)).content),
  );
}

/** Like llmChat, but messages may carry content parts (text + images) for vision models. */
export async function llmChatParts(messages: ApiMessage[], opts: ModelOptions = {}): Promise<string> {
  return withBackup(
    async () => clean((await claudeComplete(messages, opts)).reply),
    async () => {
      // The backup needs its own vision model for photos.
      const groqVision = opts.models?.length && opts.models[0] === CLAUDE_CHAT_MODEL ? groqVisionModel() : null;
      const models = groqVision ? [groqVision] : opts.models?.[0] === CLAUDE_CHAT_MODEL ? undefined : opts.models;
      return clean((await callModel(messages, { ...opts, models })).content);
    },
  );
}

function groqVisionModel(): string | null {
  const fromEnv = process.env.VISION_MODEL?.trim();
  if (fromEnv) return fromEnv;
  return getLlmConfig()?.name === "Groq" ? "qwen/qwen3.8-27b" : null;
}

/** Model that can look at photos: Claude when connected, else Groq's Qwen. Override the Groq one with VISION_MODEL. */
export function visionModel(): string | null {
  return claudeChatReady() ? CLAUDE_CHAT_MODEL : groqVisionModel();
}

/**
 * Chat with function-calling tools. The model may call tools (e.g. weather, news) one or more times;
 * we run them and feed the results back until it writes a normal reply.
 */
export async function llmChatWithTools(
  messages: ChatMessage[],
  tools: unknown[],
  runTool: (name: string, args: string) => Promise<string>,
  opts: ModelOptions = {},
): Promise<{ reply: string; toolsUsed: string[] }> {
  return withBackup(
    async () => {
      const out = await claudeComplete(messages, opts, tools as Parameters<typeof claudeComplete>[2], runTool);
      return { reply: clean(out.reply), toolsUsed: out.toolsUsed };
    },
    () => groqWithTools(messages, tools, runTool, opts),
  );
}

async function groqWithTools(
  messages: ChatMessage[],
  tools: unknown[],
  runTool: (name: string, args: string) => Promise<string>,
  opts: ModelOptions,
): Promise<{ reply: string; toolsUsed: string[] }> {
  const convo: ApiMessage[] = [...messages];
  const toolsUsed: string[] = [];
  for (let round = 0; round < 3; round++) {
    const msg = await callModel(convo, opts, tools);
    if (!msg.tool_calls?.length) return { reply: clean(msg.content), toolsUsed };
    convo.push({ role: "assistant", content: msg.content ?? "", tool_calls: msg.tool_calls });
    for (const call of msg.tool_calls) {
      toolsUsed.push(call.function.name);
      convo.push({ role: "tool", tool_call_id: call.id, content: await runTool(call.function.name, call.function.arguments) });
    }
  }
  // Still asking for tools after 3 rounds: answer with what we have.
  return { reply: clean((await callModel(convo, opts)).content), toolsUsed };
}

/** Pull the first JSON object out of a model reply, even if it added prose or code fences. */
export function parseJsonLoose<T>(text: string): T | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
