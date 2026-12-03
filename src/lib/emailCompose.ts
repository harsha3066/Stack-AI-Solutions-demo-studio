// Server-only: AI that writes emails for the Email Summarizer.
//   suggestReplies -> three different ways to answer an email (accept, ask, decline…), ready to edit
//   composeEmail   -> a complete email (subject + body) from the user's own notes, tone and length
// Runs on Claude Haiku 5.5 when ANTHROPIC_API_KEY is set, otherwise on Groq (see structured.ts).

import { z } from "zod";
import { type Email, SIGN_OFF, asText, length, tone } from "./emailStyle";
import { structuredJson } from "./structured";

export type ReplySuggestion = { label: string; reply: string };
export type ComposedEmail = { subject: string; body: string };

// ---------------- reply suggestions ----------------

const SuggestSchema = z.object({ suggestions: z.array(z.object({ label: z.string(), reply: z.string() })) });

export async function suggestReplies(email: Email, opts: { language?: string; tone?: string; length?: string; me?: string } = {}) {
  const language = opts.language || "English";
  const r = await structuredJson({
    schema: SuggestSchema,
    shape: '{"suggestions": [{"label": "", "reply": ""}]}',
    system: `You help reply to emails. Suggest exactly 3 different ways to answer this email, each a different intent that fits it (for example: agree and confirm, ask for more details, politely decline or propose an alternative; for a complaint: apologise and resolve, offer a refund or replacement, ask for order details).
For each: label = 2 to 5 words naming the intent; reply = a complete ready-to-send reply. Tone: ${tone(opts.tone)}. Length: ${length(opts.length)}. ${SIGN_OFF(opts.me)}
Use only facts from the email; where you need a detail you don't have (a date, a price), write it in [square brackets] for the user to fill in. If the email is phishing or spam, the first suggestion is "Don't reply" with a one-line explanation as its reply. Write in ${language}.`,
    user: asText(email),
    maxTokens: 6000,
  });
  return r.suggestions.slice(0, 3);
}

// ---------------- write an email from context ----------------

const ComposeSchema = z.object({ subject: z.string(), body: z.string() });

export async function composeEmail(opts: {
  context: string;
  tone?: string;
  length?: string;
  language?: string;
  to?: string;
  me?: string;
  replyTo?: Email;
}): Promise<ComposedEmail> {
  const language = opts.language || "English";
  const reply = opts.replyTo;
  return structuredJson({
    schema: ComposeSchema,
    shape: '{"subject": "", "body": ""}',
    system: `You write excellent emails. ${reply ? "Write a reply to the email below." : "Write a new email."}
Follow the user's notes exactly: they say what the email must say. Turn them into a clear, well-organised, natural email. Don't add promises, facts, prices or dates the user didn't give; if something essential is missing, put a placeholder in [square brackets].
Tone: ${tone(opts.tone)}. Length: ${length(opts.length)}.
Start with a greeting${opts.to ? ` to ${opts.to}` : reply ? " to the sender, by first name if you know it" : ""}. ${SIGN_OFF(opts.me)}
subject: ${reply ? `"Re: " followed by the original subject` : "a short, specific subject line"}. body: the email text with blank lines between paragraphs. Write in ${language}.`,
    user: `${reply ? `Email I'm replying to:\n${asText(reply, 8000)}\n\n` : ""}My notes (what the email should say):\n${opts.context}`,
    maxTokens: 6000,
  });
}
