// Small helpers used by the demo pages in the browser.
import type { ChatMessage } from "./llm";

export type ChatReply = { reply: string; mode: "live"; toolsUsed?: string[] };

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

export function sendChat(scenarioId: string, messages: (ChatMessage & { attachments?: unknown[] })[], extra: { language?: string; customer?: string; focus?: string } = {}) {
  return postJson<ChatReply>("/api/chat", { scenarioId, messages, ...extra });
}

/** Splits "[[options: A | B]]" and "[[end_call]]" control tokens out of a model reply. */
export function parseReply(raw: string) {
  let options: string[] = [];
  const text = raw
    .replace(/\[\[options:([\s\S]*?)\]\]/i, (_, list: string) => {
      options = list
        .split("|")
        .map((o) => o.trim())
        .filter(Boolean)
        .slice(0, 3);
      return "";
    })
    .replace(/\[\[end_call\]\]/gi, "")
    .trim();
  return { text, options, endCall: /\[\[end_call\]\]/i.test(raw) };
}

export function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function timeNow() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
