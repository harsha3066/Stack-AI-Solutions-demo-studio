import Link from "next/link";
import { HubStatus } from "@/components/HubStatus";
import { StackMark } from "@/components/Logo";
import { BOOK_A_CALL } from "@/components/SiteHeader";
import { LIVE_DEMOS, NEXT_DEMOS } from "@/lib/catalog";

const INDUSTRIES = ["Healthcare", "Finance", "Education", "Retail", "AgriTech", "PropTech", "Travel", "Manufacturing"];

export default function Home() {
  return (
    <main className="relative w-full flex-1">
      <div className="brand-grid pointer-events-none absolute inset-x-0 top-0 h-[560px]" />
      <div className="relative mx-auto w-full max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-mist bg-paper/70 px-3 py-1 text-xs text-fg-muted">
            <StackMark size={14} /> Demo Studio
          </span>
          <HubStatus />
        </div>

        <section className="mt-10 grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="text-5xl font-bold leading-[1.02] tracking-[-0.035em] text-fg sm:text-6xl lg:text-7xl">
              See the AI working,
              <br />
              before you build it.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-fg-muted">
              Live prototypes of the agents Stack AI Solutions ships for clients: WhatsApp assistants, voice agents,
              image and video generation. Pick a demo and try it in real time.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/demos/whatsapp" className="btn px-6 py-3">
                Try the WhatsApp assistant →
              </Link>
              <a href={BOOK_A_CALL} target="_blank" rel="noreferrer" className="btn-ghost px-6 py-3 text-sm font-medium">
                Book a 30-minute call
              </a>
            </div>
          </div>

          <div className="card p-5">
            <div className="text-xs text-fg-faint">Pick a demo to see what we can ship for you</div>
            <ul className="mt-3 divide-y divide-mist">
              {LIVE_DEMOS.map((d) => (
                <li key={d.href}>
                  <Link href={d.href} className="group flex items-center gap-3 py-3 text-sm text-fg-muted transition hover:text-white">
                    <span className="h-[3px] w-6 rounded-full bg-brand-400/60 transition group-hover:w-9 group-hover:bg-brand-400" />
                    <span className="flex-1">{d.title}</span>
                    <span className="text-fg-faint transition group-hover:translate-x-1 group-hover:text-white">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-fg-faint">
          <span className="text-xs uppercase tracking-wider">In production across</span>
          {INDUSTRIES.map((i) => (
            <span key={i} className="text-fg-muted">
              {i}
            </span>
          ))}
        </div>

        <section className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LIVE_DEMOS.map((d) => (
            <Link
              key={d.href}
              href={d.href}
              className="card group relative overflow-hidden p-6 transition hover:-translate-y-0.5 hover:border-graphite"
            >
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${d.accent} opacity-70`} />
              <div className="relative">
                <div className="text-3xl">{d.icon}</div>
                <h2 className="mt-4 text-xl font-semibold tracking-tight text-fg">{d.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-fg-muted">{d.pitch}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {d.tags.map((t) => (
                    <span key={t} className="rounded-full border border-mist bg-night/50 px-2.5 py-0.5 text-xs text-fg-muted">
                      {t}
                    </span>
                  ))}
                </div>
                <div className="mt-5 text-sm font-medium text-brand-400 transition group-hover:translate-x-1">Open demo →</div>
              </div>
            </Link>
          ))}
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight text-fg">On the roadmap</h2>
          <p className="mt-1 text-sm text-fg-faint">More demos we can add to this studio.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {NEXT_DEMOS.map((g) => (
              <div key={g.group} className="card p-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-faint">{g.group}</h3>
                <ul className="mt-3 space-y-3">
                  {g.items.map((i) => (
                    <li key={i.name}>
                      <div className="text-sm text-fg">{i.name}</div>
                      <div className="text-xs text-fg-faint">{i.fit}</div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
