// Stack AI Solutions logo: the three-layer "stack" mark and the STACK AI / SOLUTIONS wordmark,
// matching the header of stackaisolutions.com. The mark uses currentColor, so it follows the text colour.

export function StackMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      fill="currentColor"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d="M32 8 L56 20 L32 32 L8 20 Z" />
      <path d="M8 27 L32 39 L56 27 L56 34 L32 46 L8 34 Z" />
      <path d="M8 41 L32 53 L56 41 L56 48 L32 60 L8 48 Z" />
    </svg>
  );
}

export function StackLogo({ size = 21, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center ${className}`} style={{ gap: size * 0.52 }}>
      <StackMark size={size * 1.8} />
      <span className="flex flex-col items-center leading-none" style={{ fontSize: size }}>
        <span className="whitespace-nowrap font-bold tracking-[0.02em]">STACK AI</span>
        <span
          className="mt-[0.34em] whitespace-nowrap font-medium tracking-[0.5em]"
          style={{ fontSize: "0.36em", marginRight: "-0.5em" }}
        >
          SOLUTIONS
        </span>
      </span>
      <span className="sr-only">Stack AI Solutions</span>
    </span>
  );
}

/** Round avatar with the white mark on black, used for the assistant in chats and calls. */
export function StackAvatar({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#0a0a0b] text-[#f5f5f6] ring-1 ring-white/15 ${className}`}
      style={{ width: size, height: size }}
    >
      <StackMark size={size * 0.6} />
    </span>
  );
}

/** Small "Powered by Stack AI Solutions" line for demo screens of client-style assistants. */
export function PoweredBy({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] text-fg-faint ${className}`}>
      <StackMark size={12} className="text-fg-muted" /> Powered by Stack AI Solutions
    </span>
  );
}
