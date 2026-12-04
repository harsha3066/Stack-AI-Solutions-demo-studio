"use client";

export type VoiceState = "idle" | "listening" | "thinking" | "speaking";

const LABEL: Record<VoiceState, string> = {
  idle: "Tap to talk",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking…",
};

export function VoiceOrb({
  state,
  onClick,
  size = 220,
  level = 0,
  muted = false,
}: {
  state: VoiceState;
  onClick?: () => void;
  size?: number;
  /** Live mic loudness 0..1, makes the orb react to your voice. */
  level?: number;
  /** The caller's mic is muted: the orb says so instead of "Listening…". */
  muted?: boolean;
}) {
  const label = muted && state !== "idle" ? "Muted" : LABEL[state];
  const gradient =
    state === "listening"
      ? "from-brand-200 via-brand-400 to-brand-700"
      : state === "speaking"
        ? "from-white via-brand-300 to-brand-600"
        : state === "thinking"
          ? "from-brand-300 via-brand-600 to-brand-900"
          : "from-brand-400 via-brand-600 to-brand-800";
  return (
    <div className="flex flex-col items-center gap-5">
      <button
        onClick={onClick}
        aria-label={label}
        className="relative flex items-center justify-center rounded-full outline-none"
        style={{ width: size, height: size }}
      >
        {(state === "speaking" || (state === "listening" && !muted)) && (
          <>
            <span className={`orb-ring absolute inset-0 rounded-full bg-gradient-to-br ${gradient} opacity-40`} />
            <span
              className={`orb-ring absolute inset-0 rounded-full bg-gradient-to-br ${gradient} opacity-30`}
              style={{ animationDelay: "0.8s" }}
            />
          </>
        )}
        {state === "thinking" && (
          <span className="orb-thinking absolute -inset-2 rounded-full border-2 border-transparent border-t-sky-300 border-r-violet-400" />
        )}
        <span
          className="relative block h-full w-full transition-transform duration-75"
          style={{
            transform: state === "listening" && !muted ? `scale(${1 + Math.min(level, 1) * 0.18})` : undefined,
            opacity: muted && state === "listening" ? 0.45 : undefined,
          }}
        >
        <span
          className={`relative block h-full w-full rounded-full bg-gradient-to-br ${gradient} shadow-[0_0_80px_-10px] shadow-brand-500/60 orb-${state}`}
        >
          <span className="absolute inset-[18%] rounded-full bg-white/15 blur-xl" />
        </span>
        </span>
      </button>
      <div className="text-sm font-medium text-zinc-300">{label}</div>
    </div>
  );
}
