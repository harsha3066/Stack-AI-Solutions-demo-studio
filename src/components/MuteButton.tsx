"use client";

// Mute / unmute the caller's microphone during Voice Agent calls.
// "round" matches the phone-style end-call button; "pill" is a smaller inline version (used by the archived Voice Chat).

function MicIcon({ off, className = "h-6 w-6" }: { off: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3.5" />
      {off && <path d="M3.5 3.5l17 17" />}
    </svg>
  );
}

export function MuteButton({ muted, onToggle, variant = "pill" }: { muted: boolean; onToggle: () => void; variant?: "round" | "pill" }) {
  const label = muted ? "Unmute microphone" : "Mute microphone";
  if (variant === "round") {
    return (
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={muted}
          aria-label={label}
          title={label}
          className={`flex h-16 w-16 items-center justify-center rounded-full transition ${
            muted ? "bg-white text-night" : "bg-white/10 text-white hover:bg-white/20"
          }`}
        >
          <MicIcon off={muted} />
        </button>
        <span className="text-xs text-zinc-400">{muted ? "Unmute" : "Mute"}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={muted}
      aria-label={label}
      title={label}
      className={muted ? "btn inline-flex items-center gap-1.5" : "btn-ghost inline-flex items-center gap-1.5"}
    >
      <MicIcon off={muted} className="h-4 w-4" />
      {muted ? "Unmute" : "Mute"}
    </button>
  );
}
