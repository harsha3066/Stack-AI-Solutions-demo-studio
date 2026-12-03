"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";

export type Status = {
  llm: { provider: string; model: string; backup?: string } | null;
  serverSpeech: boolean;
  serverTts: boolean;
  tts?: { name: string; languages: string[] } | null;
  sandwich?: { assemblyai: boolean; claude: boolean; model: string };
};

export function useStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);
  return status;
}

/** "claude-haiku-5-5" -> "Claude Haiku 5.5"; other providers show provider · model. */
function modelLabel(provider: string, model: string) {
  const m = model.match(/^claude-([a-z]+)-(\d+)-(\d+)/);
  if (m) return `Claude ${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}`;
  return `${provider} · ${model}`;
}

export function ModeBadge({ status }: { status: Status | null }) {
  if (!status) return null;
  return status.llm ? (
    <span className="badge border-emerald-400/30 bg-emerald-400/10 text-emerald-300" title={`Model: ${status.llm.model}`}>
      ● Live AI · {modelLabel(status.llm.provider, status.llm.model)}
    </span>
  ) : (
    <span
      className="badge border-red-400/30 bg-red-400/10 text-red-300"
      title="Add ANTHROPIC_API_KEY to .env.local and save it."
    >
      ● AI not connected: add a key to .env.local
    </span>
  );
}

export function DemoShell({
  title,
  subtitle,
  badges,
  howItWorks,
  children,
}: {
  title: string;
  subtitle: string;
  badges?: ReactNode;
  howItWorks?: { steps: string[]; production: string };
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/" className="text-sm text-zinc-400 transition hover:text-white">
            ← All demos
          </Link>
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em] text-fg sm:text-4xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-fg-muted">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {badges}
          {howItWorks && (
            <button onClick={() => setOpen((o) => !o)} className="btn-ghost text-sm">
              {open ? "Hide" : "How it works"}
            </button>
          )}
        </div>
      </header>

      {open && howItWorks && (
        <section className="card mb-6 grid gap-6 p-5 md:grid-cols-2">
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">Pipeline in this demo</h2>
            <ol className="space-y-2">
              {howItWorks.steps.map((s, i) => (
                <li key={s} className="flex gap-3 text-sm text-zinc-300">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-xs font-semibold text-brand-300">
                    {i + 1}
                  </span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">In a client deployment</h2>
            <p className="text-sm leading-relaxed text-zinc-300">{howItWorks.production}</p>
          </div>
        </section>
      )}

      {children}
    </div>
  );
}

export function ScenarioPicker<T extends { id: string; icon: string; title: string; business: string; blurb: string }>({
  scenarios,
  value,
  onChange,
  disabled,
}: {
  scenarios: T[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="max-h-[470px] space-y-2 overflow-y-auto pr-1">
      {scenarios.map((s) => (
        <button
          key={s.id}
          disabled={disabled}
          onClick={() => onChange(s.id)}
          className={`w-full rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
            value === s.id
              ? "border-brand-400/60 bg-brand-500/15"
              : "border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="text-xl">{s.icon}</span>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-white">{s.title}</div>
              <div className="truncate text-xs text-zinc-400">
                {s.business} · {s.blurb}
              </div>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
