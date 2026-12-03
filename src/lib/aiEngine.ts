// Which chat engine is answering (for the status badge and "AI not connected" checks).
// Kept in its own file so the dev server picks it up without a restart.

import { claudeChatReady, CLAUDE_CHAT_MODEL } from "./claudeLlm";
import { getLlmConfig } from "./llm";

/** Is any chat AI connected (Claude, or an OpenAI-compatible provider)? */
export const aiReady = () => claudeChatReady() || !!getLlmConfig();

/** The engine chat replies come from, for the status badge. */
export function chatEngine(): { provider: string; model: string; backup?: string } | null {
  const cfg = getLlmConfig();
  if (claudeChatReady()) return { provider: "Claude", model: CLAUDE_CHAT_MODEL, ...(cfg ? { backup: cfg.name } : {}) };
  return cfg ? { provider: cfg.name, model: cfg.model } : null;
}
