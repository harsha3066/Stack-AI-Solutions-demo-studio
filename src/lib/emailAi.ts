// Server-only: AI for the Email Summarizer.
//   summarizeEmail -> summary, key points, action items, deadlines, priority, phishing check and a reply draft
//   summarizeInbox -> a short daily digest of many emails (what's urgent, what to do, what can wait)
//   (reply suggestions and "write an email" are in emailCompose.ts)
// Runs on Claude Haiku 5.5 when ANTHROPIC_API_KEY is set (structured output), otherwise on Groq (see structured.ts).

import { z } from "zod";
import { type Email, SIGN_OFF, asText, length, tone } from "./emailStyle";
import { structuredJson } from "./structured";

export type { Email } from "./emailStyle";

export type EmailSummary = {
  summary: string;
  keyPoints: string[];
  actionItems: { task: string; owner?: string; due?: string }[];
  deadlines: { what: string; when: string }[];
  priority: "high" | "medium" | "low";
  category: string;
  sentiment: "positive" | "neutral" | "negative" | "urgent";
  suspicious: { flag: boolean; reason?: string };
  reply: string;
};

export type InboxDigest = {
  overview: string;
  urgent: { id: string; reason: string }[];
  todo: string[];
  later: { id: string; reason: string }[];
};


/** Accepts only well-formed emails and trims them to sane sizes. */
export function cleanEmail(value: unknown): Email | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const str = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
  const body = str(v.body, 20_000).trim();
  if (!body) return null;
  return {
    id: str(v.id, 60) || "email",
    from: str(v.from, 200) || "Unknown sender",
    to: str(v.to, 300) || undefined,
    subject: str(v.subject, 300) || "(no subject)",
    date: str(v.date, 80) || undefined,
    body,
  };
}

// ---------------- summary of one email ----------------

const SummarySchema = z.object({
  summary: z.string(),
  keyPoints: z.array(z.string()),
  actionItems: z.array(z.object({ task: z.string(), owner: z.string(), due: z.string() })),
  deadlines: z.array(z.object({ what: z.string(), when: z.string() })),
  priority: z.enum(["high", "medium", "low"]),
  category: z.string(),
  sentiment: z.enum(["positive", "neutral", "negative", "urgent"]),
  suspicious: z.object({ flag: z.boolean(), reason: z.string() }),
  reply: z.string(),
});

export async function summarizeEmail(
  email: Email,
  opts: { language?: string; tone?: string; length?: string; me?: string } = {},
): Promise<EmailSummary> {
  const language = opts.language || "English";
  const r = await structuredJson({
    schema: SummarySchema,
    shape:
      '{"summary": "", "keyPoints": [""], "actionItems": [{"task": "", "owner": "", "due": ""}], "deadlines": [{"what": "", "when": ""}], "priority": "high|medium|low", "category": "", "sentiment": "positive|neutral|negative|urgent", "suspicious": {"flag": false, "reason": ""}, "reply": ""}',
    system: `You summarize business emails for a busy professional${opts.me ? ` (${opts.me})` : ""}. Read the whole email (it may be a long thread).
- summary: 2-3 sentences on what the email is about and what is being asked.
- keyPoints: up to 5 short facts or decisions, including numbers, amounts and names.
- actionItems: what needs to be done; owner is "You" for the reader; due is the deadline as written, or "" if none.
- deadlines: every date or time limit, exactly as written.
- priority: high = money, legal, angry customer, security, or a deadline within 3 days.
- category: one of Customer, Sales lead, Finance, Meeting, HR, IT & security, Vendor, Newsletter, Personal, Other.
- suspicious: flag phishing or scams (urgent threats, odd links or domains, requests for passwords, OTPs or payments) and say why in one line; otherwise flag false and reason "".
- reply: a ready-to-send reply. Tone: ${tone(opts.tone)}. Length: ${length(opts.length)}. Address every question and request in the email. ${SIGN_OFF(opts.me)} If the email is phishing, a newsletter or needs no reply, write "".
Use only facts in the email; never invent dates, amounts or names. Write all text in ${language}.`,
    user: asText(email),
  });
  return {
    ...r,
    keyPoints: r.keyPoints.slice(0, 6),
    actionItems: r.actionItems.filter((a) => a.task).slice(0, 8).map((a) => ({ task: a.task, owner: a.owner || undefined, due: a.due || undefined })),
    deadlines: r.deadlines.filter((d) => d.what).slice(0, 6),
    suspicious: { flag: r.suspicious.flag, reason: r.suspicious.reason || undefined },
  };
}

// ---------------- inbox digest ----------------

const DigestSchema = z.object({
  overview: z.string(),
  urgent: z.array(z.object({ id: z.string(), reason: z.string() })),
  todo: z.array(z.string()),
  later: z.array(z.object({ id: z.string(), reason: z.string() })),
});

export async function summarizeInbox(emails: Email[], opts: { language?: string } = {}): Promise<InboxDigest> {
  const language = opts.language || "English";
  // Each email is cut short so a whole inbox fits in one request.
  const inbox = emails
    .slice(0, 30)
    .map((e) => `### id=${e.id}\n${asText(e, 900)}`)
    .join("\n\n");
  const r = await structuredJson({
    schema: DigestSchema,
    shape: '{"overview": "", "urgent": [{"id": "", "reason": ""}], "todo": [""], "later": [{"id": "", "reason": ""}]}',
    system: `You are an executive assistant. Read the inbox and produce:
- overview: 2 sentences on what is going on in this inbox.
- urgent: emails that need attention today, each with the email id and a one-line reason.
- todo: up to 6 concrete to-dos for the reader, most important first, with deadlines when stated.
- later: emails that can wait (newsletter, FYI, no action), each with id and reason.
Every email id goes in exactly one of urgent or later. Flag likely phishing in urgent with the reason "Looks like phishing: do not click". Use only facts in the emails. Write all text in ${language}.`,
    user: inbox,
    maxTokens: 4000,
  });
  return { ...r, todo: r.todo.slice(0, 8) };
}
