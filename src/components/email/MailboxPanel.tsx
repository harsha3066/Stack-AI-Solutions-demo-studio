"use client";

// Connects the Email Summarizer to a real mailbox (read-only) and loads the latest received emails.
// Gmail / Google Workspace: "Sign in with Google". Other providers: IMAP (configured in .env.local).

import { useCallback, useEffect, useState } from "react";

export type LoadedEmail = {
  id: string;
  from: string;
  to?: string;
  subject: string;
  date?: string;
  receivedAt?: string;
  body: string;
  preview: string;
  unread: boolean;
};

type MailStatus = {
  google: { configured: boolean; connected: boolean; email: string | null };
  imap: { configured: boolean; account: string | null };
};

export function MailboxPanel({ onLoaded, onError }: { onLoaded: (emails: LoadedEmail[], account: string) => void; onError: (msg: string) => void }) {
  const [status, setStatus] = useState<MailStatus | null>(null);
  const [count, setCount] = useState(20);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState<"google" | "imap" | null>(null);

  const refresh = useCallback(() => {
    fetch("/api/mail/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);
  useEffect(refresh, [refresh]);

  async function load(source: "google" | "imap") {
    setLoading(source);
    try {
      const res = await fetch(`/api/mail/inbox?source=${source}&max=${count}&unread=${unreadOnly ? 1 : 0}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Couldn't load emails (${res.status})`);
      onLoaded(data.emails ?? [], data.account ?? "");
      if (!data.emails?.length) onError(unreadOnly ? "No unread emails in the inbox." : "The inbox is empty.");
    } catch (err) {
      onError((err as Error).message);
      refresh();
    } finally {
      setLoading(null);
    }
  }

  async function disconnect() {
    await fetch("/api/mail/logout", { method: "POST" }).catch(() => {});
    onLoaded([], "");
    refresh();
  }

  if (!status) return <div className="p-3 text-xs text-fg-faint">Checking mailbox connections…</div>;
  const nothingSetUp = !status.google.configured && !status.imap.configured;

  return (
    <div className="space-y-2.5 border-b border-mist p-3 text-sm">
      {nothingSetUp ? (
        <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
          <div className="mb-1 font-semibold">Connect your mailbox (one-time setup)</div>
          <div>
            <strong>Gmail / Google Workspace:</strong> add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to <code>.env.local</code>.
          </div>
          <div className="mt-1">
            <strong>Any other mail (IMAP):</strong> add <code>IMAP_HOST</code>, <code>IMAP_USER</code> and <code>IMAP_PASSWORD</code> (an app password).
          </div>
          <div className="mt-1 text-amber-200/80">Step-by-step instructions are in the README, section &quot;Connect a real mailbox&quot;.</div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 text-xs text-fg-muted">
            <label className="flex items-center gap-1.5">
              Load
              <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="input w-auto px-2 py-1 text-xs">
                {[10, 20, 30, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              latest
            </label>
            <label className="ml-auto flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} className="accent-brand-400" />
              unread only
            </label>
          </div>

          {status.google.configured &&
            (status.google.connected ? (
              <div className="flex items-center gap-2">
                <button onClick={() => load("google")} disabled={!!loading} className="btn flex-1 py-1.5 text-sm">
                  {loading === "google" ? "Loading…" : `📥 Load Gmail`}
                </button>
                <button onClick={disconnect} className="btn-ghost px-3 py-1.5 text-xs" title="Disconnect Gmail">
                  Disconnect
                </button>
              </div>
            ) : (
              <a href="/api/mail/google/login" className="btn w-full py-1.5 text-sm">
                <span className="font-bold text-[#4285f4]">G</span> Sign in with Google
              </a>
            ))}
          {status.google.connected && status.google.email && <div className="text-xs text-fg-faint">Connected: {status.google.email} (read-only)</div>}

          {status.imap.configured && (
            <button onClick={() => load("imap")} disabled={!!loading} className={`${status.google.configured ? "btn-ghost" : "btn"} w-full py-1.5 text-sm`}>
              {loading === "imap" ? "Loading…" : `📥 Load ${status.imap.account}`}
            </button>
          )}
          <div className="text-[11px] text-fg-faint">Read-only: nothing is sent, deleted or marked as read. Emails are shown here and sent to the AI only when you ask.</div>
        </>
      )}
    </div>
  );
}
