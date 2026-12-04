"use client";

// A phone-shaped frame (bezel, punch-hole camera, status bar) for showing a chat the way it looks on a mobile.
// On small screens (a real phone) the frame is dropped and the chat fills the width.

import { type ReactNode, useEffect, useState } from "react";

function clock() {
  return new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?[ap]m$/i, "");
}

function StatusIcons() {
  return (
    <span className="flex items-center gap-1.5" aria-hidden>
      {/* signal */}
      <svg viewBox="0 0 18 12" className="h-3 w-[18px]" fill="currentColor">
        <rect x="0" y="8" width="3" height="4" rx="0.6" />
        <rect x="5" y="5.5" width="3" height="6.5" rx="0.6" />
        <rect x="10" y="3" width="3" height="9" rx="0.6" />
        <rect x="15" y="0" width="3" height="12" rx="0.6" />
      </svg>
      {/* wifi */}
      <svg viewBox="0 0 16 12" className="h-3 w-4" fill="currentColor">
        <path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.3-1.4A10.2 10.2 0 0 0 8 .3 10.2 10.2 0 0 0 .7 3.2L2 4.6a8.3 8.3 0 0 1 6-2.4Z" />
        <path d="M8 5.6c1.4 0 2.6.5 3.6 1.4l1.3-1.4A7.2 7.2 0 0 0 8 3.7a7.2 7.2 0 0 0-4.9 1.9l1.3 1.4c1-.9 2.2-1.4 3.6-1.4Z" />
        <path d="M8 9c.5 0 1 .2 1.3.5L8 11.7 6.7 9.5c.3-.3.8-.5 1.3-.5Z" />
      </svg>
      {/* battery */}
      <svg viewBox="0 0 26 12" className="h-3 w-[26px]" fill="none" stroke="currentColor">
        <rect x="0.5" y="0.5" width="22" height="11" rx="2.5" strokeOpacity="0.6" />
        <rect x="2" y="2" width="16" height="8" rx="1.3" fill="currentColor" stroke="none" />
        <path d="M24 4v4" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.6" />
      </svg>
    </span>
  );
}

export function PhoneFrame({ children, statusBarColor = "#006e5c" }: { children: ReactNode; statusBarColor?: string }) {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => setTime(clock());
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="mx-auto w-full max-w-[400px] sm:rounded-[3.1rem] sm:border-[11px] sm:border-[#1b1b1d] sm:bg-black sm:shadow-[0_40px_90px_-25px_rgba(0,0,0,0.9)] sm:ring-1 sm:ring-white/15">
      <div className="relative flex h-[min(820px,calc(100svh-170px))] min-h-[620px] flex-col overflow-hidden bg-[#0b141a] sm:rounded-[2.35rem]">
        {/* Status bar with a punch-hole camera */}
        <div className="relative hidden h-8 shrink-0 items-center justify-between px-7 text-[12.5px] font-semibold text-white sm:flex" style={{ backgroundColor: statusBarColor }}>
          <span suppressHydrationWarning>{time}</span>
          <span className="absolute left-1/2 top-1.5 h-[18px] w-[18px] -translate-x-1/2 rounded-full bg-black ring-2 ring-black/40" aria-hidden />
          <StatusIcons />
        </div>
        <div className="relative min-h-0 flex-1">{children}</div>
        {/* Gesture bar */}
        <div className="hidden h-5 shrink-0 items-center justify-center bg-[#0b141a] sm:flex" aria-hidden>
          <span className="h-1 w-28 rounded-full bg-white/40" />
        </div>
      </div>
    </div>
  );
}
