"use client";

// Writes emails with AI, in the tone and length chosen in the toolbar:
//  - reply mode (an email is given): 3 reply suggestions, or "write a reply from my notes"
//  - new email mode: "write an email from my notes"
// The result goes into an editable draft with Copy / Open in Gmail / Open in mail app. Nothing is sent automatically.

import { useState } from "react";
import { postJson } from "@/lib/client";

type Mail = { id: string; from: string; to?: string; subject: string; date?: string; body: string };
type Suggestion = { label: string; reply: string };

const emailAddress = (from: string) => from.match(/<([^>]+)>/)?.[1] ?? (from.includes("@") ? from.trim() : "");

export function EmailWriter({
  email,
  tone,
  length,
  language,
  toneLabel,
  initialBody,
}: {
  email?: Mail;
  tone: string;
  length: string;
  language: string;
  toneLabel: string;
  /** e.g. the reply drafted with the summary */
  initialBody?: string;
}) {
  const replying = !!email;
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [notes, setNotes] = useState("");
  const [to, setTo] = useState(email ? emailAddress(email.from) : "");
  const [subject, setSubject] = useState(email ? `Re: ${email.subject.replace(/^re:\s*/i, "")}` : "");
  const [body, setBody] = useState(initialBody ?? "");
  const [busy, setBusy] = useState<"suggest" | "compose" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const plain = email ? { id: email.id, from: email.from, to: email.to, subject: email.subject, date: email.date, body: email.body } : undefined;

  async function suggest() {
    if (!plain) return;
    setBusy("suggest");
    setError(null);
    try {
      const r = await postJson<{ suggestions: Suggestion[] }>("/api/email-assist", { mode: "suggest", email: plain, tone, length, language });
      setSuggestions(r.suggestions);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function compose() {
    if (!notes.trim()) return setError("Write a few notes first: what should the email say?");
    setBusy("compose");
    setError(null);
    try {
      const r = await postJson<{ subject: string; body: string }>("/api/email-assist", {
        mode: "compose",
        context: notes,
        tone,
        length,
        language,
        to: replying ? undefined : to,
        replyTo: plain,
      });
      setSubject(r.subject);
      setBody(r.body);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    const text = `${subject ? `Subject: ${subject}\n\n` : ""}${body}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const mailtoUrl = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <div className="space-y-4 rounded-xl border border-mist bg-night/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold text-fg">{replying ? "✍️ Reply" : "✍️ Write a new email"}</div>
        <div className="text-xs text-fg-faint">
          Style: {toneLabel} · {length} (change in the toolbar above)
        </div>
      </div>

      {replying && (
        <div>
          <div className="flex items-center justify-between">
            <div className="label mb-0">Suggested replies</div>
            <button onClick={suggest} disabled={!!busy} className="btn-ghost py-1 text-xs">
              {busy === "suggest" ? "Thinking…" : suggestions ? "↻ New suggestions" : "💡 Suggest replies"}
            </button>
          </div>
          {busy === "suggest" && <div className="shimmer mt-2 h-20 rounded-lg" />}
          {suggestions && busy !== "suggest" && (
            <div className="mt-2 grid gap-2 md:grid-cols-3">
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => setBody(s.reply)}
                  className="rounded-lg border border-mist bg-paper/70 p-3 text-left transition hover:border-brand-400/60"
                  title="Use this reply"
                >
                  <div className="text-sm font-medium text-fg">{s.label}</div>
                  <div className="mt-1 line-clamp-4 text-xs leading-relaxed text-fg-muted">{s.reply}</div>
                  <div className="mt-1.5 text-[11px] text-brand-300">Use this →</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div>
        <div className="label">{replying ? "Or write the reply from your notes" : "What should the email say?"}</div>
        {!replying && (
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="To (optional): name or email" className="input mb-2" />
        )}
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            replying
              ? "e.g. say sorry, chairs will reach by Saturday 5 PM, offer a 10% discount"
              : "e.g. tell the team the launch moves from 15 Jan to 29 Jan because QA needs time; venue booking still due Friday; thank them"
          }
          className="input min-h-[80px] text-[13.5px]"
        />
        <button onClick={compose} disabled={!!busy} className="btn mt-2">
          {busy === "compose" ? "Writing…" : replying ? "✨ Write my reply" : "✨ Write my email"}
        </button>
      </div>

      {error && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">⚠️ {error}</div>}

      {(body || subject) && (
        <div className="space-y-2">
          <div className="label mb-0">Draft (edit freely)</div>
          {replying && <input value={to} onChange={(e) => setTo(e.target.value)} className="input py-1.5 text-sm" placeholder="To" />}
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className="input py-1.5 text-sm" placeholder="Subject" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} className="input min-h-[220px] text-[13.5px] leading-relaxed" />
          <div className="flex flex-wrap gap-2">
            <button onClick={copy} className="btn-ghost py-1.5 text-sm">
              {copied ? "✓ Copied" : "⧉ Copy"}
            </button>
            <a href={gmailUrl} target="_blank" rel="noreferrer" className="btn-ghost py-1.5 text-sm">
              Open in Gmail ↗
            </a>
            <a href={mailtoUrl} className="btn-ghost py-1.5 text-sm">
              ✉️ Open in mail app
            </a>
          </div>
          <div className="text-[11px] text-fg-faint">Nothing is sent automatically: the draft opens in your mail so you can check it and press Send.</div>
        </div>
      )}
    </div>
  );
}
