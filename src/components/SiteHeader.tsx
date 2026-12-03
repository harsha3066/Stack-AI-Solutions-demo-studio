"use client";

// Top bar shown on every page, styled like the stackaisolutions.com header:
// logo on the left, demo links in the middle, "Book a call" pill on the right.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { StackLogo } from "./Logo";

export const BOOK_A_CALL = "https://www.stackaisolutions.com/appointment";

const LINKS = [
  { href: "/demos/whatsapp", label: "WhatsApp" },
  { href: "/demos/voice-chat", label: "Voice Chat" },
  { href: "/demos/voice-agent", label: "Call Agents" },
  { href: "/demos/email", label: "Email Summarizer" },
  { href: "/demos/document", label: "Documents" },
];

export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-[#242427] bg-[#0a0a0b]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
        <Link href="/" className="text-[#f5f5f6]" onClick={() => setOpen(false)}>
          <StackLogo size={18} />
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-full px-3 py-1.5 text-sm transition ${
                path === l.href ? "bg-white/10 text-white" : "text-[#c6c7cb] hover:text-white"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a href={BOOK_A_CALL} target="_blank" rel="noreferrer" className="btn hidden px-4 py-2 sm:inline-flex">
            Book a call
          </a>
          <button
            onClick={() => setOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#242427] text-[#c6c7cb] md:hidden"
            aria-label="Menu"
          >
            {open ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-[#242427] px-4 py-3 md:hidden">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={`block rounded-lg px-3 py-2 text-sm ${path === l.href ? "bg-white/10 text-white" : "text-[#c6c7cb]"}`}
            >
              {l.label}
            </Link>
          ))}
          <a href={BOOK_A_CALL} target="_blank" rel="noreferrer" className="btn mt-2 w-full">
            Book a call
          </a>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[#242427]">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[#8c8e94] sm:px-8">
        <div className="flex items-center gap-4 text-[#c6c7cb]">
          <StackLogo size={14} />
          <span className="text-[#8c8e94]">The full stack of AI, shipped into production.</span>
        </div>
        <div className="flex flex-wrap gap-4">
          <a href="https://www.stackaisolutions.com" target="_blank" rel="noreferrer" className="hover:text-white">
            stackaisolutions.com ↗
          </a>
          <a href="mailto:support@stackaisolutions.com" className="hover:text-white">
            support@stackaisolutions.com
          </a>
          <span>Demo studio · sample data is fictional</span>
        </div>
      </div>
    </footer>
  );
}
