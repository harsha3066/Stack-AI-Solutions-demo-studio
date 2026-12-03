"use client";

// Email Summarizer: pick an email from the sample inbox or YOUR mailbox (Gmail sign-in or IMAP, read-only),
// paste or upload one, and the AI returns a summary, key points, action items, deadlines, priority and a
// phishing check. It also suggests replies and writes emails from your notes, in the tone and length you choose.
// "Summarize inbox" turns the whole inbox into a short daily digest.

import { useEffect, useState } from "react";
import { DemoShell } from "@/components/DemoShell";
import { EmailWriter } from "@/components/email/EmailWriter";
import { type LoadedEmail, MailboxPanel } from "@/components/email/MailboxPanel";
import { postJson } from "@/lib/client";
import type { Email, EmailSummary, InboxDigest } from "@/lib/emailAi";
import { SAMPLE_EMAILS } from "@/lib/sampleEmails";

type InboxEmail = Email & { preview: string; time: string; unread?: boolean };

const LANGS = ["English", "Hindi", "Telugu"];
const TONES = [
  { id: "formal", label: "Formal" },
  { id: "friendly", label: "Friendly" },
  { id: "informal", label: "Informal" },
  { id: "firm", label: "Polite but firm" },
  { id: "apologetic", label: "Apologetic" },
  { id: "enthusiastic", label: "Enthusiastic" },
];
const LENGTHS = [
  { id: "short", label: "Short" },
  { id: "medium", label: "Medium" },
  { id: "detailed", label: "Detailed" },
];

/** "9:12 AM" for today, "Tue" this week, otherwise "2 Dec". */
function timeLabel(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

const PRIORITY_STYLE: Record<EmailSummary["priority"], string> = {
  high: "border-red-400/40 bg-red-500/15 text-red-300",
  medium: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  low: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300",
};

function senderName(from: string) {
  return from.replace(/<.*>/, "").replace(/"/g, "").trim() || from;
}

function initials(from: string) {
  return senderName(from)
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** Very small .eml reader: headers, then the text/plain part (quoted-printable decoded). */
function parseEml(raw: string, fileName: string): InboxEmail {
  const text = raw.replace(/\r\n/g, "\n");
  const split = text.indexOf("\n\n");
  const head = split > 0 ? text.slice(0, split).replace(/\n[ \t]+/g, " ") : "";
  let body = split > 0 ? text.slice(split + 2) : text;
  const header = (name: string) => head.match(new RegExp(`^${name}:\\s*(.*)$`, "im"))?.[1]?.trim();
  const boundary = head.match(/boundary="?([^";\n]+)"?/i)?.[1];
  if (boundary) {
    const parts = body.split(`--${boundary}`);
    const plain = parts.find((p) => /content-type:\s*text\/plain/i.test(p)) ?? parts.find((p) => /content-type:\s*text\/html/i.test(p));
    if (plain) {
      const i = plain.replace(/\r\n/g, "\n").indexOf("\n\n");
      const qp = /quoted-printable/i.test(plain.slice(0, i));
      body = plain.slice(i + 2);
      if (qp) body = body.replace(/=\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
      if (/text\/html/i.test(plain.slice(0, i))) body = body.replace(/<[^>]+>/g, " ");
    }
  }
  body = body.trim();
  if (!head && !body) throw new Error("That file is empty.");
  return {
    id: `upload-${Date.now()}`,
    from: header("From") ?? "Uploaded email",
    to: header("To"),
    subject: header("Subject") ?? fileName,
    date: header("Date"),
    body: body || text,
    time: "Now",
    preview: body.replace(/\s+/g, " ").slice(0, 90),
  };
}

export default function EmailDemo() {
  const [inbox, setInbox] = useState<InboxEmail[]>(SAMPLE_EMAILS);
  const [selectedId, setSelectedId] = useState<string>(SAMPLE_EMAILS[0].id);
  const [language, setLanguage] = useState("English");
  const [tone, setTone] = useState("formal");
  const [length, setLength] = useState("medium");
  const [source, setSource] = useState<"sample" | "mine">("sample");
  const [account, setAccount] = useState("");
  const [writingNew, setWritingNew] = useState(false);
  const [summaries, setSummaries] = useState<Record<string, EmailSummary>>({});
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [digest, setDigest] = useState<InboxDigest | null>(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState({ from: "", subject: "", body: "" });
  const [showBody, setShowBody] = useState(true);
  const [done, setDone] = useState<Record<string, boolean>>({});

  const selected = inbox.find((e) => e.id === selectedId) ?? inbox[0];
  const key = (id: string) => `${id}|${language}|${tone}|${length}`;

  // Back from "Sign in with Google": switch to My mailbox (or show why sign-in failed).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const err = q.get("mail_error");
    const connected = q.get("connected");
    if (!err && !connected) return;
    window.history.replaceState(null, "", window.location.pathname);
    // Deferred so it isn't a synchronous state update inside the effect.
    setTimeout(() => {
      if (connected) switchSource("mine");
      if (err) setError(err);
    }, 0);
  }, []);

  function switchSource(next: "sample" | "mine") {
    setSource(next);
    setDigest(null);
    setWritingNew(false);
    setComposing(false);
    const list = next === "sample" ? SAMPLE_EMAILS : [];
    setInbox(list);
    setSelectedId(list[0]?.id ?? "");
    if (next === "sample") setAccount("");
  }

  function onMailboxLoaded(emails: LoadedEmail[], acct: string) {
    const list: InboxEmail[] = emails.map((e) => ({ ...e, time: timeLabel(e.receivedAt) }));
    setInbox(list);
    setAccount(acct);
    setSelectedId(list[0]?.id ?? "");
    setDigest(null);
    setWritingNew(false);
  }
  const summary = selected ? summaries[key(selected.id)] : undefined;

  function open(id: string) {
    setSelectedId(id);
    setComposing(false);
    setWritingNew(false);
    setError(null);
    setShowBody(true);
    setInbox((list) => list.map((e) => (e.id === id ? { ...e, unread: false } : e)));
  }

  async function summarize(email: InboxEmail) {
    setLoading(email.id);
    setError(null);
    try {
      const plain = { id: email.id, from: email.from, to: email.to, subject: email.subject, date: email.date, body: email.body };
      const result = await postJson<EmailSummary>("/api/email-summary", { email: plain, language, tone, length });
      setSummaries((s) => ({ ...s, [key(email.id)]: result }));
      setShowBody(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(null);
    }
  }

  async function summarizeInbox() {
    setLoading("inbox");
    setError(null);
    try {
      const emails = inbox.map(({ id, from, to, subject, date, body }) => ({ id, from, to, subject, date, body }));
      setDigest(await postJson<InboxDigest>("/api/email-summary", { emails, language }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(null);
    }
  }

  function addEmail(email: InboxEmail) {
    setInbox((list) => [email, ...list]);
    setSelectedId(email.id);
    setComposing(false);
    setWritingNew(false);
    summarize(email);
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setError("That file is larger than 2 MB.");
    try {
      addEmail(parseEml(await file.text(), file.name));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const byId = Object.fromEntries(inbox.map((e) => [e.id, e]));

  return (
    <DemoShell
      title="Email Summarizer"
      subtitle="Load your own inbox (Gmail or any IMAP mailbox) or use the sample one. Get summaries, action items and deadlines, spot phishing, get reply suggestions, and have emails written from your notes in the tone and length you want."
    >
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button onClick={summarizeInbox} disabled={!!loading || !inbox.length} className="btn">
          {loading === "inbox" ? "Reading inbox…" : "✨ Summarize whole inbox"}
        </button>
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          Language
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="input w-auto py-1.5">
            {LANGS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          Tone
          <select value={tone} onChange={(e) => setTone(e.target.value)} className="input w-auto py-1.5">
            {TONES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          Length
          <select value={length} onChange={(e) => setLength(e.target.value)} className="input w-auto py-1.5">
            {LENGTHS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <span className="text-xs text-fg-faint">
          {source === "sample" ? "Sample inbox with fictional emails." : account ? `Your mailbox: ${account} (read-only).` : "Connect your mailbox on the left."} Nothing is stored.
        </span>
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2 text-sm text-red-200">
          <span>⚠️ {error}</span>
          <button onClick={() => setError(null)}>✕</button>
        </div>
      )}

      {/* Inbox digest */}
      {digest && (
        <section className="card mb-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-brand-400">Inbox digest</div>
              <p className="mt-1 text-[15px] text-fg">{digest.overview}</p>
            </div>
            <button onClick={() => setDigest(null)} className="text-fg-faint hover:text-fg" aria-label="Close digest">
              ✕
            </button>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <div className="mb-2 text-sm font-semibold text-red-300">🔴 Needs attention today</div>
              <ul className="space-y-2">
                {digest.urgent.map((u) => (
                  <li key={u.id}>
                    <button onClick={() => open(u.id)} className="w-full rounded-lg border border-mist bg-night/50 p-2.5 text-left hover:border-graphite">
                      <div className="truncate text-sm text-fg">{byId[u.id]?.subject ?? u.id}</div>
                      <div className="text-xs text-fg-muted">{u.reason}</div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-2 text-sm font-semibold text-brand-300">✅ Your to-do list</div>
              <ul className="space-y-1.5 text-sm text-fg-muted">
                {digest.todo.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="text-brand-400">•</span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-2 text-sm font-semibold text-emerald-300">🟢 Can wait</div>
              <ul className="space-y-2">
                {digest.later.map((u) => (
                  <li key={u.id}>
                    <button onClick={() => open(u.id)} className="w-full rounded-lg border border-mist bg-night/50 p-2.5 text-left hover:border-graphite">
                      <div className="truncate text-sm text-fg">{byId[u.id]?.subject ?? u.id}</div>
                      <div className="text-xs text-fg-muted">{u.reason}</div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Inbox */}
        <aside className="card flex max-h-[760px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-mist px-4 py-3">
            <div className="flex rounded-full border border-mist p-0.5 text-xs">
              {(
                [
                  ["sample", "Sample inbox"],
                  ["mine", "My mailbox"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => switchSource(id)}
                  className={`rounded-full px-3 py-1 transition ${source === id ? "bg-fg font-medium text-night" : "text-fg-muted hover:text-fg"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="text-xs text-fg-faint">{inbox.filter((e) => e.unread).length} unread</span>
          </div>
          {source === "mine" && <MailboxPanel onLoaded={onMailboxLoaded} onError={setError} />}
          <div className="flex gap-2 border-b border-mist p-3">
            <button
              onClick={() => {
                setWritingNew(true);
                setComposing(false);
              }}
              className="btn-ghost flex-1 px-2 py-1.5 text-xs"
            >
              ✍️ Write new
            </button>
            <button
              onClick={() => {
                setComposing(true);
                setWritingNew(false);
              }}
              className="btn-ghost flex-1 px-2 py-1.5 text-xs"
            >
              📋 Paste
            </button>
            <label className="btn-ghost flex-1 cursor-pointer px-2 py-1.5 text-xs">
              📎 Upload
              <input type="file" accept=".eml,.txt,message/rfc822,text/plain" className="hidden" onChange={onUpload} />
            </label>
          </div>
          <ul className="flex-1 overflow-y-auto">
            {!inbox.length && (
              <li className="p-5 text-center text-sm text-fg-faint">
                {source === "mine" ? "Load your emails above to see them here." : "No emails."}
              </li>
            )}
            {inbox.map((e) => {
              const s = summaries[key(e.id)];
              return (
                <li key={e.id}>
                  <button
                    onClick={() => open(e.id)}
                    className={`flex w-full gap-3 border-b border-mist/70 px-4 py-3 text-left transition ${
                      e.id === selected?.id && !composing && !writingNew ? "bg-brand-800/40" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fog text-xs font-semibold text-fg-muted">
                      {initials(e.from)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={`truncate text-sm ${e.unread ? "font-semibold text-fg" : "text-fg-muted"}`}>{senderName(e.from)}</span>
                        <span className="shrink-0 text-[11px] text-fg-faint">{e.time}</span>
                      </span>
                      <span className={`block truncate text-[13px] ${e.unread ? "text-fg" : "text-fg-muted"}`}>{e.subject}</span>
                      <span className="block truncate text-xs text-fg-faint">{e.preview}</span>
                      {s && (
                        <span className="mt-1 flex gap-1.5">
                          <span className={`rounded-full border px-1.5 text-[10px] uppercase ${PRIORITY_STYLE[s.priority]}`}>{s.priority}</span>
                          {s.suspicious.flag && <span className="rounded-full border border-red-400/40 bg-red-500/15 px-1.5 text-[10px] text-red-300">⚠ phishing</span>}
                        </span>
                      )}
                    </span>
                    {e.unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-400" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Reading pane */}
        <section className="card min-w-0 p-5">
          {writingNew ? (
            <EmailWriter key="new" tone={tone} length={length} language={language} toneLabel={TONES.find((t) => t.id === tone)?.label ?? tone} />
          ) : composing ? (
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                if (!draft.body.trim()) return;
                addEmail({
                  id: `pasted-${Date.now()}`,
                  from: draft.from.trim() || "Pasted email",
                  subject: draft.subject.trim() || "(no subject)",
                  body: draft.body,
                  time: "Now",
                  preview: draft.body.replace(/\s+/g, " ").slice(0, 90),
                });
                setDraft({ from: "", subject: "", body: "" });
              }}
              className="space-y-3"
            >
              <h2 className="text-lg font-semibold text-fg">Paste an email or a whole thread</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">From (optional)</label>
                  <input value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className="input" placeholder="Name <email>" />
                </div>
                <div>
                  <label className="label">Subject (optional)</label>
                  <input value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} className="input" />
                </div>
              </div>
              <div>
                <label className="label">Email text</label>
                <textarea
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  className="input min-h-[280px] font-mono text-[13px]"
                  placeholder="Paste the email here, including earlier replies if it's a thread…"
                />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={!draft.body.trim() || !!loading} className="btn">
                  ✨ Summarize
                </button>
                <button type="button" onClick={() => setComposing(false)} className="btn-ghost">
                  Cancel
                </button>
              </div>
            </form>
          ) : selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold tracking-tight text-fg">{selected.subject}</h2>
                  <div className="mt-1 text-sm text-fg-muted">
                    {selected.from}
                    {selected.date ? <span className="text-fg-faint"> · {selected.date}</span> : null}
                  </div>
                </div>
                <button onClick={() => summarize(selected)} disabled={!!loading} className="btn shrink-0">
                  {loading === selected.id ? "Summarizing…" : summary ? "↻ Summarize again" : "✨ Summarize this email"}
                </button>
              </div>

              {loading === selected.id && <div className="shimmer h-28 rounded-xl" />}

              {summary && (
                <div className="space-y-4">
                  {summary.suspicious.flag && (
                    <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">
                      <strong>⚠️ This looks like phishing.</strong> {summary.suspicious.reason?.replace(/[.\s]*$/, ".")} Don&apos;t click links or share passwords or OTPs.
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <span className={`badge uppercase ${PRIORITY_STYLE[summary.priority]}`}>{summary.priority} priority</span>
                    <span className="badge border-mist bg-fog text-fg-muted">{summary.category}</span>
                    <span className="badge border-mist bg-fog text-fg-muted">Tone: {summary.sentiment}</span>
                  </div>

                  <div className="rounded-xl border border-brand-400/30 bg-brand-900/60 p-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-brand-400">Summary</div>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-fg">{summary.summary}</p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    {summary.keyPoints.length > 0 && (
                      <div>
                        <div className="label">Key points</div>
                        <ul className="space-y-1.5 text-sm text-fg-muted">
                          {summary.keyPoints.map((k) => (
                            <li key={k} className="flex gap-2">
                              <span className="text-brand-400">•</span>
                              {k}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="space-y-4">
                      {summary.actionItems.length > 0 && (
                        <div>
                          <div className="label">Action items</div>
                          <ul className="space-y-1.5">
                            {summary.actionItems.map((a, i) => {
                              const id = `${selected.id}-${i}`;
                              return (
                                <li key={id}>
                                  <label className="flex cursor-pointer gap-2 text-sm text-fg-muted">
                                    <input type="checkbox" checked={!!done[id]} onChange={() => setDone((d) => ({ ...d, [id]: !d[id] }))} className="mt-1 accent-brand-400" />
                                    <span className={done[id] ? "line-through opacity-60" : ""}>
                                      {a.task}
                                      {(a.owner || a.due) && (
                                        <span className="ml-1 text-xs text-fg-faint">
                                          ({[a.owner, a.due && `due ${a.due}`].filter(Boolean).join(", ")})
                                        </span>
                                      )}
                                    </span>
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                      {summary.deadlines.length > 0 && (
                        <div>
                          <div className="label">Deadlines</div>
                          <ul className="space-y-1 text-sm text-fg-muted">
                            {summary.deadlines.map((d) => (
                              <li key={d.what + d.when}>
                                📅 <strong className="text-fg">{d.when}</strong> · {d.what}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              )}

              <EmailWriter
                key={`${selected.id}|${summary ? "s" : "n"}`}
                email={selected}
                tone={tone}
                length={length}
                language={language}
                toneLabel={TONES.find((t) => t.id === tone)?.label ?? tone}
                initialBody={summary?.reply}
              />

              <div className="rounded-xl border border-mist bg-night/40">
                <button onClick={() => setShowBody((v) => !v)} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm text-fg-muted">
                  <span>{showBody ? "Original email" : "Show original email"}</span>
                  <span>{showBody ? "▲" : "▼"}</span>
                </button>
                {showBody && (
                  <pre className="max-h-[420px] overflow-y-auto whitespace-pre-wrap border-t border-mist px-4 py-3 font-sans text-[13.5px] leading-relaxed text-fg-muted">
                    {selected.body}
                  </pre>
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-h-[360px] flex-col items-center justify-center gap-2 text-center text-sm text-fg-faint">
              <span className="text-3xl">📭</span>
              {source === "mine" ? "Connect and load your mailbox on the left, or write a new email." : "Pick an email on the left."}
            </div>
          )}
        </section>
      </div>
    </DemoShell>
  );
}
