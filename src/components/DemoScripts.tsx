"use client";

// "Demo scripts" panel under the WhatsApp chat: a sample conversation per industry showing what a
// client can tap or type and how the assistant replies.

import { Fragment, type ReactNode, useMemo } from "react";
import { DEMO_SCRIPTS, resolveScript } from "@/lib/waScripts";
import { StackAvatar } from "./Logo";

/** WhatsApp *bold* / _italic_ for the sample bubbles. */
function format(text: string): ReactNode[] {
  return text.split("\n").map((line, li) => (
    <Fragment key={li}>
      {li > 0 && <br />}
      {line.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).map((part, pi) =>
        /^\*[^*]+\*$/.test(part) ? (
          <strong key={pi}>{part.slice(1, -1)}</strong>
        ) : /^_[^_]+_$/.test(part) ? (
          <em key={pi}>{part.slice(1, -1)}</em>
        ) : (
          <Fragment key={pi}>{part}</Fragment>
        ),
      )}
    </Fragment>
  ));
}

export function DemoScripts({ selected }: { selected: string | null }) {
  const script = DEMO_SCRIPTS.find((s) => s.id === selected);
  const { steps } = useMemo(() => (script ? resolveScript(script) : { steps: [] }), [script]);

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-fg">Demo script{script ? `: ${script.label}` : "s"}</h2>
          <p className="mt-1 max-w-2xl text-sm text-fg-muted">
            {script
              ? "A sample conversation for this industry: what a customer can tap or type, and how the assistant replies."
              : "Tap an industry above the chat to see a sample conversation for it."}
          </p>
        </div>
      </div>

      {script && (
      <div className="mt-4">
        {/* Sample conversation */}
        <div className="overflow-hidden rounded-xl border border-mist">
          <div className="flex items-center gap-3 bg-[#008069] px-4 py-2.5 text-white">
            <StackAvatar size={32} />
            <div className="min-w-0">
              <div className="truncate text-[15px]">{script.title}</div>
              <div className="text-[12px] text-white/80">Sample conversation · {steps.length} messages from the customer</div>
            </div>
          </div>
          <div className="wa-wallpaper max-h-[620px] space-y-2 overflow-y-auto px-[4%] py-4 text-[#e9edef]">
            {steps.map((st, i) => (
              <div key={i} className="space-y-1.5">
                {/* Customer */}
                <div className="flex justify-end">
                  <div className="max-w-[65%] rounded-lg rounded-tr-none bg-[#005c4b] px-2.5 py-1.5 text-[13.5px] leading-[18px] shadow">
                    <div className="mb-0.5 text-[10.5px] font-medium uppercase tracking-wide text-[#a7d8cd]">
                      {st.kind === "tap" ? "👆 Taps" : "⌨️ Types"} · step {i + 1}
                    </div>
                    <span dir="auto">{st.user}</span>
                  </div>
                </div>
                {/* Assistant */}
                {st.reply && (
                  <div className="flex flex-col items-start">
                    <div className="max-w-[65%] rounded-lg rounded-tl-none bg-[#202c33] px-2.5 py-1.5 text-[13.5px] leading-[18px] shadow">
                      <div className="whitespace-pre-wrap break-words" dir="auto">
                        {format(st.reply)}
                      </div>
                      {st.ai && <div className="mt-1 text-right text-[10.5px] text-[#8696a0]">✨ Written live by the AI, wording varies</div>}
                    </div>
                    {st.buttons.length > 0 && (
                      <div className="mt-1 flex max-w-[65%] flex-wrap gap-1">
                        {st.buttons.map((b) => (
                          <span
                            key={b.label}
                            className={`rounded-md px-2 py-1 text-[11.5px] ${
                              steps[i + 1]?.user === b.label ? "bg-[#00a884] text-white" : "bg-[#202c33] text-[#00a884]"
                            }`}
                          >
                            {b.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

      </div>
      )}
    </section>
  );
}
