"use client";

// "Scan QR" button: shows a QR code that opens this demo in the visitor's own phone browser.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

type Share = { url: string; kind: "public" | "wifi" | "local-only"; svg: string };

function QrIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
      <rect x="3" y="3" width="7" height="7" rx="1.2" />
      <rect x="14" y="3" width="7" height="7" rx="1.2" />
      <rect x="3" y="14" width="7" height="7" rx="1.2" />
      <path d="M14 14h3v3M21 14v.01M14 21h.01M17.5 21H21v-3.5" />
    </svg>
  );
}

export function QrShare({ path, label = "Scan QR", title = "Open on your phone" }: { path: string; label?: string; title?: string }) {
  const [open, setOpen] = useState(false);
  const [share, setShare] = useState<Share | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || share) return;
    fetch(`/api/share-link?path=${encodeURIComponent(path)}`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.svg) throw new Error(data.error || "Couldn't make the QR code.");
        setShare(data);
      })
      .catch((e: Error) => setError(e.message));
  }, [open, share, path]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function copy() {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn inline-flex items-center gap-2 text-sm">
        <QrIcon />
        {label}
      </button>

      {open &&
        createPortal(
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="relative w-full max-w-sm rounded-2xl border border-white/10 bg-[#111b21] p-6 text-center text-[#e9edef] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button onClick={() => setOpen(false)} className="absolute right-4 top-3 text-xl text-[#8696a0] hover:text-white" aria-label="Close">
              ✕
            </button>
            <div className="mx-auto mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-[#00a884]/15 text-[#00a884]">
              <QrIcon className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-[#8696a0]">Point your phone camera at the code and tap the link to chat with the assistant in your own browser.</p>

            <div className="mx-auto mt-5 flex aspect-square w-60 items-center justify-center rounded-xl bg-white p-3">
              {share ? (
                <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: share.svg }} />
              ) : error ? (
                <span className="px-4 text-sm text-red-600">{error}</span>
              ) : (
                <span className="h-8 w-8 animate-spin rounded-full border-4 border-[#00a884] border-t-transparent" aria-label="Loading" />
              )}
            </div>

            {share && (
              <>
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#202c33] px-3 py-2 text-left">
                  <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-[#d1d7db]" title={share.url}>
                    {share.url}
                  </span>
                  <button onClick={copy} className="shrink-0 text-xs font-medium text-[#00a884] hover:underline">
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                {share.kind === "wifi" && (
                  <p className="mt-3 text-xs leading-relaxed text-[#8696a0]">
                    The phone must be on the <span className="text-[#e9edef]">same Wi-Fi</span> as this computer. Chat, menus and attachments
                    work; voice typing needs the secure (https) link of the live site.
                  </p>
                )}
                {share.kind === "local-only" && (
                  <p className="mt-3 text-xs leading-relaxed text-amber-300">
                    This computer isn&apos;t on a network, so phones can&apos;t open this link. Connect to Wi-Fi and open the QR again.
                  </p>
                )}
              </>
            )}
          </div>
        </div>,
          document.body, // outside the page header, so the overlay always covers and centres on the whole screen
        )}
    </>
  );
}
