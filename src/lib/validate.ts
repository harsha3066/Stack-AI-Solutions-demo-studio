import type { ChatMessage } from "./llm";

/** Accepts only user/assistant turns with string content, trimmed to sane sizes. */
export function cleanMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (m): m is ChatMessage =>
        !!m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
    )
    .slice(-40)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
}

export function errorResponse(err: unknown, status = 500) {
  const message = err instanceof Error ? err.message : String(err);
  if (err instanceof Error && err.message.startsWith("AI is not connected")) status = 503;
  console.error("[api]", message);
  return Response.json({ error: message }, { status });
}
