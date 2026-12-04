// Server-only: read the latest emails from a real mailbox for the Email Summarizer (read-only).
//
//  - Gmail / Google Workspace: "Sign in with Google" (OAuth, scope gmail.readonly). Needs GOOGLE_CLIENT_ID and
//    GOOGLE_CLIENT_SECRET in .env.local. Tokens stay on this server (in memory) behind an httpOnly session cookie.
//  - Any IMAP mailbox (Zoho, cPanel/company mail, Outlook where IMAP is enabled, Gmail with an app password):
//    IMAP_HOST, IMAP_USER and IMAP_PASSWORD (an app password) in .env.local.
//
// Nothing is stored on disk and no email is changed: listing never marks messages as read.

import { randomBytes } from "node:crypto";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

export type InboxEmail = {
  id: string;
  from: string;
  to?: string;
  subject: string;
  date?: string;
  /** ISO time, for sorting and display. */
  receivedAt?: string;
  body: string;
  preview: string;
  unread: boolean;
};

// ---------------- sessions (in memory, survive dev hot reloads) ----------------

type GoogleTokens = { access: string; refresh?: string; expiresAt: number };
type Session = { google?: GoogleTokens & { email?: string }; oauthState?: string };
const g = globalThis as unknown as { __mailSessions?: Map<string, Session> };
const sessions = (g.__mailSessions ??= new Map<string, Session>());
export const SESSION_COOKIE = "mail_sid";

export function sessionFrom(request: Request): { id: string; session: Session; isNew: boolean } {
  const cookie = request.headers.get("cookie") ?? "";
  const id = cookie.match(new RegExp(`${SESSION_COOKIE}=([a-f0-9]{48})`))?.[1];
  if (id && sessions.has(id)) return { id, session: sessions.get(id)!, isNew: false };
  const fresh = randomBytes(24).toString("hex");
  const session: Session = {};
  sessions.set(fresh, session);
  return { id: fresh, session, isNew: true };
}

export function sessionCookie(id: string) {
  return `${SESSION_COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 8}`;
}

export function endSession(id: string) {
  sessions.delete(id);
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

// ---------------- what is configured ----------------

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
export const imapConfigured = () => !!(process.env.IMAP_HOST?.trim() && process.env.IMAP_USER?.trim() && process.env.IMAP_PASSWORD?.trim());
export const imapAccount = () => process.env.IMAP_USER?.trim() ?? "";

// ---------------- helpers ----------------

function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

function finishEmail(e: Omit<InboxEmail, "preview" | "body"> & { body: string }): InboxEmail {
  const body = e.body.replace(/\r/g, "").trim().slice(0, 20_000) || "(no text)";
  return { ...e, body, preview: body.replace(/\s+/g, " ").slice(0, 110) };
}

// ---------------- Gmail ----------------

const GOOGLE_SCOPES = ["https://www.googleapis.com/auth/gmail.readonly", "openid", "email"];

export function googleAuthUrl(origin: string, state: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: `${origin}/api/mail/google/callback`,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function googleToken(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!.trim(), client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(), ...body }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(data.error_description || data.error || `Google sign-in failed (${res.status})`);
  return data as { access_token: string; refresh_token?: string; expires_in: number };
}

export async function googleExchangeCode(session: Session, code: string, origin: string) {
  const t = await googleToken({ code, grant_type: "authorization_code", redirect_uri: `${origin}/api/mail/google/callback` });
  session.google = { access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + (t.expires_in - 60) * 1000 };
  const profile = await gmail(session, "profile").catch(() => null);
  session.google.email = profile?.emailAddress;
}

async function googleAccess(session: Session) {
  const tok = session.google;
  if (!tok) throw Object.assign(new Error("Not signed in to Google."), { status: 401 });
  if (Date.now() < tok.expiresAt) return tok.access;
  if (!tok.refresh) throw Object.assign(new Error("Google sign-in expired. Please sign in again."), { status: 401 });
  const t = await googleToken({ refresh_token: tok.refresh, grant_type: "refresh_token" });
  tok.access = t.access_token;
  tok.expiresAt = Date.now() + (t.expires_in - 60) * 1000;
  return tok.access;
}

async function gmail(session: Session, path: string) {
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
    headers: { Authorization: `Bearer ${await googleAccess(session)}` },
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error?.message || `Gmail returned ${res.status}`), { status: res.status });
  return data;
}

type GmailPart = { mimeType?: string; body?: { data?: string }; parts?: GmailPart[]; headers?: { name: string; value: string }[] };

function gmailBody(part: GmailPart): { plain: string; html: string } {
  const decode = (d?: string) => (d ? Buffer.from(d.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8") : "");
  let plain = "";
  let html = "";
  const walk = (p: GmailPart) => {
    if (p.mimeType === "text/plain" && !plain) plain = decode(p.body?.data);
    else if (p.mimeType === "text/html" && !html) html = decode(p.body?.data);
    p.parts?.forEach(walk);
  };
  walk(part);
  return { plain, html };
}

export async function listGmail(session: Session, max: number, unreadOnly: boolean): Promise<InboxEmail[]> {
  const q = new URLSearchParams({ maxResults: String(max), labelIds: "INBOX" });
  if (unreadOnly) q.set("q", "is:unread");
  const list = await gmail(session, `messages?${q}`);
  const ids: string[] = (list.messages ?? []).map((m: { id: string }) => m.id);
  const out: InboxEmail[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const batch = await Promise.all(ids.slice(i, i + 10).map((id) => gmail(session, `messages/${id}?format=full`)));
    for (const m of batch) {
      const headers: { name: string; value: string }[] = m.payload?.headers ?? [];
      const h = (n: string) => headers.find((x) => x.name.toLowerCase() === n)?.value;
      const { plain, html } = gmailBody(m.payload ?? {});
      out.push(
        finishEmail({
          id: `g-${m.id}`,
          from: h("from") ?? "Unknown sender",
          to: h("to"),
          subject: h("subject") ?? "(no subject)",
          date: h("date"),
          receivedAt: m.internalDate ? new Date(Number(m.internalDate)).toISOString() : undefined,
          body: plain || htmlToText(html) || m.snippet || "",
          unread: (m.labelIds ?? []).includes("UNREAD"),
        }),
      );
    }
  }
  return out;
}

// ---------------- IMAP ----------------

export async function listImap(max: number, unreadOnly: boolean): Promise<InboxEmail[]> {
  const client = new ImapFlow({
    host: process.env.IMAP_HOST!.trim(),
    port: Number(process.env.IMAP_PORT?.trim() || 993),
    secure: (process.env.IMAP_SECURE?.trim() ?? "true") !== "false",
    auth: { user: process.env.IMAP_USER!.trim(), pass: process.env.IMAP_PASSWORD!.trim() },
    logger: false,
  });
  await client.connect();
  const lock = await client.getMailboxLock("INBOX", { readOnly: true }); // read-only: nothing gets marked as read
  try {
    const found = await client.search(unreadOnly ? { seen: false } : { all: true }, { uid: true });
    const uids = (Array.isArray(found) ? found : []).slice(-max);
    if (!uids.length) return [];
    const msgs = await client.fetchAll(uids.join(","), { uid: true, flags: true, internalDate: true, source: true }, { uid: true });
    const out: InboxEmail[] = [];
    for (const m of msgs) {
      if (!m.source) continue;
      const mail = await simpleParser(m.source);
      out.push(
        finishEmail({
          id: `i-${m.uid}`,
          from: mail.from?.text || "Unknown sender",
          to: Array.isArray(mail.to) ? mail.to.map((t) => t.text).join(", ") : mail.to?.text,
          subject: mail.subject || "(no subject)",
          date: mail.date?.toUTCString(),
          receivedAt: (mail.date ?? (m.internalDate ? new Date(m.internalDate) : undefined))?.toISOString(),
          body: mail.text || (typeof mail.html === "string" ? htmlToText(mail.html) : ""),
          unread: !(m.flags?.has("\\Seen") ?? false),
        }),
      );
    }
    return out.sort((a, b) => (b.receivedAt ?? "").localeCompare(a.receivedAt ?? ""));
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }
}
