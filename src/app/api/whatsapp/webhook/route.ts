// Ready-to-connect webhook for real WhatsApp messages through Twilio.
// 1. Create a Twilio account and join the free WhatsApp Sandbox.
// 2. Expose this app publicly (e.g. `npx ngrok http 3000` or deploy to Vercel).
// 3. In the sandbox settings set "When a message comes in" to https://<your-host>/api/whatsapp/webhook (POST).
// 4. Optionally set WHATSAPP_SCENARIO in .env.local (default: wa-general, the Stack AI Assistant).
// Messages sent to the sandbox number are then answered by the same agent as the browser demo.
// NOTE: conversation memory here is in-process only; use a database/Redis in production,
// and validate the X-Twilio-Signature header before going live.

import { agentTurn, greetingFor } from "@/lib/agent";
import type { ChatMessage } from "@/lib/llm";
import { getScenario } from "@/lib/scenarios";

const conversations = new Map<string, ChatMessage[]>();

function twiml(text: string) {
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response><Message>${safe}</Message></Response>`, {
    headers: { "Content-Type": "text/xml" },
  });
}

/** WhatsApp has no buttons via plain TwiML, so turn [[options: ...]] into a numbered list. */
function toPlainWhatsApp(reply: string) {
  return reply.replace(/\[\[options:([\s\S]*?)\]\]/, (_, list: string) =>
    list
      .split("|")
      .map((o, i) => `${i + 1}. ${o.trim()}`)
      .join("\n"),
  );
}

export async function POST(request: Request) {
  const form = await request.formData();
  const from = String(form.get("From") ?? "unknown");
  const text = String(form.get("Body") ?? "").trim().slice(0, 1000);
  const scenario = getScenario(process.env.WHATSAPP_SCENARIO ?? "wa-general") ?? getScenario("wa-general")!;

  if (!conversations.has(from) || /^(hi|hello|start|menu)$/i.test(text)) {
    conversations.set(from, [{ role: "assistant", content: greetingFor(scenario) }]);
    if (/^(hi|hello|start|menu)$/i.test(text) || !text) return twiml(toPlainWhatsApp(greetingFor(scenario)));
  }

  const history = conversations.get(from)!;
  history.push({ role: "user", content: text });
  try {
    const { reply } = await agentTurn({ scenario, messages: history });
    history.push({ role: "assistant", content: reply });
    conversations.set(from, history.slice(-30));
    return twiml(toPlainWhatsApp(reply));
  } catch (err) {
    console.error("[whatsapp]", err);
    return twiml("Sorry, I'm having trouble right now. A team member will get back to you shortly.");
  }
}
