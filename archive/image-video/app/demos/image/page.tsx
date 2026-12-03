"use client";

import { useEffect, useState } from "react";
import { DemoShell, ModeBadge, useStatus } from "@/components/DemoShell";
import { postJson } from "@/lib/client";
import { type Aspect, fetchImagePatiently } from "@/lib/imageClient";

const STYLES = [
  { id: "photo", label: "Photorealistic", text: "photorealistic, natural light, 50mm lens, high detail" },
  { id: "studio", label: "Studio product shot", text: "professional studio product photography, soft box lighting, clean background, commercial" },
  { id: "3d", label: "3D render", text: "3D render, soft global illumination, octane style, smooth materials" },
  { id: "flat", label: "Flat illustration", text: "flat vector illustration, bold shapes, clean modern colour palette" },
  { id: "anime", label: "Anime", text: "anime style, vibrant colours, detailed background" },
  { id: "watercolor", label: "Watercolour", text: "soft watercolour painting, paper texture" },
  { id: "cinematic", label: "Cinematic", text: "cinematic still, dramatic lighting, shallow depth of field, film grain" },
];

const USE_CASES = [
  { label: "🛍️ Ecommerce product", prompt: "A pair of white leather sneakers on a pastel podium with soft shadows", style: "studio", aspect: "square" },
  { label: "📣 Instagram ad", prompt: "A happy young woman holding an iced coffee in a sunny cafe, space for text on the left", style: "photo", aspect: "portrait" },
  { label: "🏠 Real estate interior", prompt: "A bright modern living room in a luxury apartment with floor-to-ceiling windows and a city view", style: "photo", aspect: "landscape" },
  { label: "🍛 Restaurant menu", prompt: "Hyderabadi chicken biryani in a copper handi, garnished with fried onions and mint, top-down", style: "photo", aspect: "square" },
  { label: "🩺 Healthcare banner", prompt: "Friendly doctor talking with an elderly patient in a calm modern clinic", style: "flat", aspect: "landscape" },
  { label: "🎓 Course poster", prompt: "Students learning artificial intelligence with glowing holographic charts", style: "3d", aspect: "portrait" },
] as const;

const ASPECT_CLASS: Record<Aspect, string> = {
  square: "aspect-square",
  landscape: "aspect-video",
  portrait: "aspect-[9/16]",
};

type Generated = { url: string; prompt: string; aspect: Aspect; seed: number };

export default function ImageDemo() {
  const status = useStatus();
  const [prompt, setPrompt] = useState<string>(USE_CASES[0].prompt);
  const [style, setStyle] = useState<string>("studio");
  const [aspect, setAspect] = useState<Aspect>("square");
  const [busy, setBusy] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [waitLeft, setWaitLeft] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<Generated[]>([]);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (!busy) return;
    const start = Date.now();
    const id = setInterval(() => setElapsed(Math.round((Date.now() - start) / 1000)), 250);
    return () => clearInterval(id);
  }, [busy]);

  const styleText = STYLES.find((s) => s.id === style)?.text ?? "";

  async function enhance() {
    setEnhancing(true);
    setError(null);
    try {
      const res = await postJson<{ prompt: string }>("/api/enhance-prompt", { prompt, style: styleText });
      setPrompt(res.prompt);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnhancing(false);
    }
  }

  async function generate() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    setWaitLeft(0);
    const full = prompt.includes(styleText) ? prompt : `${prompt}, ${styleText}`;
    const seed = Math.floor(Math.random() * 1_000_000);
    try {
      const url = await fetchImagePatiently(full, aspect, seed, setWaitLeft);
      setGallery((g) => [{ url, prompt: full, aspect, seed }, ...g]);
      setSelected(0);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setWaitLeft(0);
    }
  }

  const current = gallery[selected];

  return (
    <DemoShell
      title="AI Image Generation"
      subtitle="Turn one sentence into marketing-ready visuals: product shots, ads, banners and social posts, in any style or size."
      badges={
        <>
          <ModeBadge status={status} kind="image" />
          <ModeBadge status={status} />
        </>
      }
      howItWorks={{
        steps: [
          "The user describes the image; the LLM can optionally expand it into a detailed prompt.",
          "A diffusion model (FLUX via Pollinations here) generates the image at the chosen size.",
          "Results are kept in a gallery to compare, regenerate and download.",
        ],
        production:
          "For clients we add brand consistency (fine-tuned LoRA styles, logo and colour rules), product-accurate photos (background replacement on real product shots), batch generation from a catalogue CSV, and integrations that post straight to Shopify, Instagram or a CMS. Paid models such as FLUX Pro, Imagen or GPT-Image give the highest quality.",
      }}
    >
      <div className="grid flex-1 gap-6 lg:grid-cols-[400px_1fr]">
        <aside className="card space-y-5 p-5">
          <div>
            <h2 className="label">Quick start: business use cases</h2>
            <div className="flex flex-wrap gap-1.5">
              {USE_CASES.map((u) => (
                <button
                  key={u.label}
                  onClick={() => {
                    setPrompt(u.prompt);
                    setStyle(u.style);
                    setAspect(u.aspect);
                  }}
                  className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/30 hover:text-white"
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="prompt">
              Describe the image
            </label>
            <textarea id="prompt" rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} className="input resize-none" />
            <button onClick={enhance} disabled={enhancing || !prompt.trim()} className="btn-ghost mt-2 w-full text-sm">
              {enhancing ? "Enhancing…" : "✨ Enhance prompt with AI"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="style">
                Style
              </label>
              <select id="style" value={style} onChange={(e) => setStyle(e.target.value)} className="input">
                {STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="aspect">
                Size
              </label>
              <select id="aspect" value={aspect} onChange={(e) => setAspect(e.target.value as Aspect)} className="input">
                <option value="square">Square 1:1 (post)</option>
                <option value="landscape">Landscape 16:9 (banner)</option>
                <option value="portrait">Portrait 9:16 (story)</option>
              </select>
            </div>
          </div>
          <button onClick={generate} disabled={busy || !prompt.trim()} className="btn w-full py-3">
            {busy ? (waitLeft ? `Free tier queue · ${waitLeft}s` : `Generating… ${elapsed}s`) : "🎨 Generate image"}
          </button>
          {error && <p className="text-sm text-red-300">⚠ {error}</p>}
          {status?.image.includes("free") && (
            <p className="text-xs text-zinc-500">
              Free tier: about one image every 45 seconds; waits are handled automatically. A free Pollinations key removes the limit.
            </p>
          )}
        </aside>

        <section className="flex flex-col gap-4">
          <div className="card flex min-h-[420px] flex-1 items-center justify-center p-4">
            {busy && !current ? (
              <div className={`shimmer w-full max-w-lg rounded-xl ${ASPECT_CLASS[aspect]}`} />
            ) : current ? (
              <div className="flex w-full flex-col items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={current.url}
                  alt={current.prompt}
                  className={`max-h-[560px] w-auto rounded-xl object-contain shadow-2xl ${busy ? "opacity-40" : ""}`}
                />
                <div className="flex w-full max-w-2xl items-start justify-between gap-3">
                  <p className="line-clamp-2 text-xs text-zinc-400">{current.prompt}</p>
                  <a href={current.url} download={`stack-ai-image-${current.seed}.jpg`} className="btn-ghost shrink-0 text-sm">
                    ⬇ Download
                  </a>
                </div>
              </div>
            ) : (
              <div className="text-center text-zinc-500">
                <div className="text-5xl">🖼️</div>
                <p className="mt-3 text-sm">Pick a use case or write a prompt, then press Generate.</p>
              </div>
            )}
          </div>
          {gallery.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {gallery.map((g, i) => (
                <button
                  key={g.url}
                  onClick={() => setSelected(i)}
                  className={`h-20 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${i === selected ? "border-brand-400" : "border-transparent opacity-70"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </DemoShell>
  );
}
