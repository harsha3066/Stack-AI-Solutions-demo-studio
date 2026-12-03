"use client";

import { useEffect, useRef } from "react";
import type { Turn } from "./useVoiceConversation";

export function Transcript({
  turns,
  interim,
  agentName,
  userLabel = "You",
  className = "",
}: {
  turns: Turn[];
  interim?: string;
  agentName: string;
  userLabel?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" });
  }, [turns, interim]);

  return (
    <div ref={ref} className={`space-y-3 overflow-y-auto ${className}`}>
      {turns.length === 0 && !interim && <p className="text-sm text-zinc-500">The live transcript appears here.</p>}
      {turns.map((t, i) => (
        <div key={i} className={`flex ${t.role === "user" ? "justify-end" : "justify-start"}`}>
          <div
            className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
              t.role === "user" ? "rounded-br-sm bg-brand-500/25 text-brand-50" : "rounded-bl-sm bg-white/[0.07] text-zinc-200"
            }`}
          >
            <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              {t.role === "user" ? userLabel : agentName}
              {t.shown !== undefined && <span className="ml-1.5 normal-case tracking-normal text-brand-300">● speaking</span>}
            </div>
            {t.shown !== undefined ? (
              <>
                {t.content.slice(0, t.shown)}
                <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-brand-300" />
              </>
            ) : (
              t.content
            )}
          </div>
        </div>
      ))}
      {interim && (
        <div className="flex justify-end">
          <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-dashed border-brand-400/40 px-3.5 py-2 text-sm text-brand-100">
            <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              {userLabel} <span className="ml-1 normal-case tracking-normal text-emerald-300">● speaking</span>
            </div>
            <span className="italic">{interim}</span>
            <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-emerald-300" />
          </div>
        </div>
      )}
    </div>
  );
}
