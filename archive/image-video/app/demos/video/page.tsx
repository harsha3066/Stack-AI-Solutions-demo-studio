"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Scene, Storyboard } from "@/app/api/storyboard/route";
import { DemoShell, ModeBadge, useStatus } from "@/components/DemoShell";
import { useSpeech } from "@/components/useSpeech";
import { END_CARD, type RenderScene, buildTimeline, drawFrame, sceneAt, startMusic } from "@/components/videoRenderer";
import { postJson } from "@/lib/client";
import { fetchImagePatiently } from "@/lib/imageClient";

const TOPICS = [
  "How an AI WhatsApp assistant helps a restaurant take more orders",
  "Launch promo for a new family dental clinic",
  "Why AI voice agents never miss a customer call",
  "Weekend sale reel for a fashion store",
];

const STYLES = [
  { id: "flat", label: "Flat illustration", text: "flat vector illustration, clean modern colours, soft gradients" },
  { id: "3d", label: "3D render", text: "3D render, soft lighting, pastel colours, cute stylised" },
  { id: "cinematic", label: "Cinematic photo", text: "cinematic photo, dramatic lighting, shallow depth of field" },
  { id: "anime", label: "Anime", text: "anime style, vibrant colours, detailed background" },
];

type Visual = "images" | "motion";
type Format = "landscape" | "portrait";
type ImgState = { status: "idle" | "loading" | "waiting" | "done" | "error"; wait?: number; img?: HTMLImageElement };

const SIZE: Record<Format, [number, number]> = { landscape: [1280, 720], portrait: [720, 1280] };

function pickMime() {
  const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

export default function VideoDemo() {
  const status = useStatus();
  const speech = useSpeech("en-IN");
  const [topic, setTopic] = useState(TOPICS[0]);
  const [visual, setVisual] = useState<Visual>("motion");
  const [style, setStyle] = useState("flat");
  const [format, setFormat] = useState<Format>("landscape");
  const [sceneCount, setSceneCount] = useState(4);
  const [brand, setBrand] = useState("Stack AI Solutions");
  const [narrate, setNarrate] = useState(true);
  const [music, setMusic] = useState(true);

  const [board, setBoard] = useState<Storyboard | null>(null);
  const [imgs, setImgs] = useState<ImgState[]>([]);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState<"preview" | "record" | null>(null);
  const [progress, setProgress] = useState(0);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [voiceInExport, setVoiceInExport] = useState(false);
  const voiceCache = useRef(new Map<string, Blob | null>());

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const [W, H] = SIZE[format];

  const renderScenes = useCallback(
    (): RenderScene[] =>
      (board?.scenes ?? []).map((s, i) => ({ ...s, image: visual === "images" ? (imgs[i]?.img ?? null) : null })),
    [board, imgs, visual],
  );

  const font = () => (typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily : "sans-serif");

  // Draw a still frame whenever the inputs change (and nothing is playing).
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || playingRef.current) return;
    const scenes = renderScenes();
    if (!scenes.length) {
      ctx.fillStyle = "#0b0f1a";
      ctx.fillRect(0, 0, W, H);
      return;
    }
    drawFrame(ctx, W, H, scenes, buildTimeline(scenes), 1.6, { brand, tagline: "Built with AI", font: font() });
  }, [renderScenes, W, H, brand]);

  async function writeScript() {
    abortRef.current?.abort();
    setWriting(true);
    setError(null);
    setExportUrl(null);
    try {
      const styleText = STYLES.find((s) => s.id === style)?.text ?? "";
      const res = await postJson<Storyboard>("/api/storyboard", { topic, style: styleText, scenes: sceneCount });
      setBoard(res);
      setImgs(res.scenes.map(() => ({ status: "idle" })));
      if (visual === "images") generateVisuals(res.scenes);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setWriting(false);
    }
  }

  async function generateVisuals(scenes: Scene[] = board?.scenes ?? []) {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const update = (i: number, s: ImgState) => setImgs((prev) => prev.map((p, k) => (k === i ? s : p)));
    for (let i = 0; i < scenes.length; i++) {
      if (ac.signal.aborted) return;
      update(i, { status: "loading" });
      try {
        const url = await fetchImagePatiently(
          scenes[i].imagePrompt,
          format,
          1000 + i * 17,
          (s) => update(i, s > 0 ? { status: "waiting", wait: s } : { status: "loading" }),
          ac.signal,
        );
        const img = new Image();
        img.src = url;
        await img.decode();
        update(i, { status: "done", img });
      } catch (err) {
        if (ac.signal.aborted) return;
        console.warn("scene image failed", err);
        update(i, { status: "error" });
      }
    }
  }

  function editScene(i: number, patch: Partial<Scene>) {
    setBoard((b) => (b ? { ...b, scenes: b.scenes.map((s, k) => (k === i ? { ...s, ...patch } : s)) } : b));
  }

  /** Natural-voice clip for a narration line (cached so preview and export reuse it). */
  async function voiceClip(text: string) {
    if (!voiceCache.current.has(text)) voiceCache.current.set(text, await speech.fetchVoice(text));
    return voiceCache.current.get(text) ?? null;
  }

  async function play(record: boolean) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !board || preparing) return;
    const scenes = renderScenes();
    const opts = { brand, tagline: "Built with AI", font: font() };
    setExportUrl(null);

    const audioCtx = new AudioContext();
    let stopMusic: (() => void) | null = null;
    let recorder: MediaRecorder | null = null;
    let narrationSource: AudioBufferSourceNode | null = null;
    const chunks: Blob[] = [];
    const dest = record ? audioCtx.createMediaStreamDestination() : null;
    const outputs: AudioNode[] = dest ? [audioCtx.destination, dest] : [audioCtx.destination];

    // Pre-generate the voice-over so it stays in sync and can be recorded into the export.
    let voices: (AudioBuffer | null)[] = scenes.map(() => null);
    if (narrate) {
      setPreparing(true);
      try {
        const clips = await Promise.all(scenes.map((s) => voiceClip(s.narration)));
        voices = await Promise.all(
          clips.map(async (b) => (b ? audioCtx.decodeAudioData(await b.arrayBuffer()).catch(() => null) : null)),
        );
      } finally {
        setPreparing(false);
      }
    }
    const naturalNarration = narrate && voices.every(Boolean);
    const tl = buildTimeline(scenes, voices.map((v) => (v ? v.duration + 0.9 : 0)));

    if (music) stopMusic = startMusic(audioCtx, outputs);
    if (record) {
      const stream = canvas.captureStream(30);
      dest?.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      const mimeType = pickMime();
      recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 6_000_000 });
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.start(250);
      setVoiceInExport(naturalNarration);
    }

    playingRef.current = true;
    setPlaying(record ? "record" : "preview");
    const t0 = performance.now();
    let lastScene = -1;
    let lastUi = 0;

    const finish = () => {
      playingRef.current = false;
      stopMusic?.();
      try {
        narrationSource?.stop();
      } catch {}
      speech.stopSpeaking();
      if (recorder) {
        const rec = recorder;
        rec.onstop = () => {
          const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
          setExportUrl(URL.createObjectURL(blob));
        };
        setTimeout(() => rec.state !== "inactive" && rec.stop(), 300);
      }
      setTimeout(() => audioCtx.close(), 800);
      setPlaying(null);
      setProgress(0);
    };

    const frame = () => {
      if (!playingRef.current) return finish();
      const t = (performance.now() - t0) / 1000;
      if (t >= tl.total) {
        drawFrame(ctx, W, H, scenes, tl, tl.total - 0.01, opts);
        return finish();
      }
      drawFrame(ctx, W, H, scenes, tl, t, opts);
      const i = t < tl.total - END_CARD ? sceneAt(tl, t) : -1;
      if (i !== lastScene) {
        lastScene = i;
        if (narrate && i >= 0) {
          const buffer = voices[i];
          if (buffer) {
            narrationSource = audioCtx.createBufferSource();
            narrationSource.buffer = buffer;
            outputs.forEach((o) => narrationSource!.connect(o));
            narrationSource.start();
          } else {
            speech.speak(scenes[i].narration); // browser voice (not captured in exports)
          }
        }
      }
      if (t - lastUi > 0.1) {
        lastUi = t;
        setProgress(t / tl.total);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  function stop() {
    playingRef.current = false;
  }

  const totalSeconds = board ? Math.round(buildTimeline(renderScenes()).total) : 0;
  const imagesDone = imgs.filter((i) => i.status === "done").length;
  const imagesBusy = imgs.some((i) => i.status === "loading" || i.status === "waiting");

  return (
    <DemoShell
      title="Animated Video Generation"
      subtitle="Type a topic and get a narrated, animated explainer video: AI writes the script, creates the scenes and animates them with captions and music."
      badges={
        <>
          <ModeBadge status={status} />
          <ModeBadge status={status} kind="image" />
        </>
      }
      howItWorks={{
        steps: [
          "The LLM writes a storyboard: headline, narration and an image prompt for every scene.",
          "Each scene gets an AI-generated image (or an instant motion-graphics background).",
          "The browser animates everything: Ken Burns camera moves, kinetic text, word-by-word captions, transitions and an end card.",
          "Narration is spoken with text-to-speech, and the video exports as a .webm file with music.",
        ],
        production:
          "For clients we render server-side (Remotion or FFmpeg) with professional voice-overs (ElevenLabs), brand templates, logos and fonts, and export MP4 in every social format. For fully generated footage, the same storyboard is sent to text-to-video models such as Google Veo, Kling, Runway or Luma, and talking-avatar videos can be added with HeyGen-style avatars.",
      }}
    >
      <div className="grid flex-1 gap-6 xl:grid-cols-[380px_1fr]">
        <aside className="card space-y-4 p-5">
          <div>
            <label className="label" htmlFor="topic">
              Video topic
            </label>
            <textarea id="topic" rows={3} value={topic} onChange={(e) => setTopic(e.target.value)} className="input resize-none" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TOPICS.map((t) => (
                <button
                  key={t}
                  onClick={() => setTopic(t)}
                  className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-left text-xs text-zinc-300 hover:border-white/30"
                >
                  {t.length > 38 ? `${t.slice(0, 38)}…` : t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="label">Visuals</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["motion", "⚡ Motion graphics", "Instant, no images"],
                  ["images", "🖼️ AI images", "Generated per scene"],
                ] as const
              ).map(([id, label, hint]) => (
                <button
                  key={id}
                  onClick={() => setVisual(id)}
                  disabled={!!playing}
                  className={`rounded-xl border px-3 py-2 text-left transition ${
                    visual === id ? "border-brand-400/60 bg-brand-500/15" : "border-white/10 bg-white/[0.03] hover:border-white/25"
                  }`}
                >
                  <div className="text-sm font-medium text-white">{label}</div>
                  <div className="text-xs text-zinc-400">{hint}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="vstyle">
                Image style
              </label>
              <select id="vstyle" className="input" value={style} onChange={(e) => setStyle(e.target.value)}>
                {STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="fmt">
                Format
              </label>
              <select
                id="fmt"
                className="input"
                value={format}
                disabled={!!playing}
                onChange={(e) => {
                  setFormat(e.target.value as Format);
                  setImgs((p) => p.map(() => ({ status: "idle" })));
                }}
              >
                <option value="landscape">16:9 YouTube</option>
                <option value="portrait">9:16 Reel / Short</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="scenes">
                Scenes
              </label>
              <select id="scenes" className="input" value={sceneCount} onChange={(e) => setSceneCount(Number(e.target.value))}>
                {[3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} scenes
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="brand">
                Brand
              </label>
              <input id="brand" className="input" value={brand} onChange={(e) => setBrand(e.target.value.slice(0, 40))} />
            </div>
          </div>
          <div className="flex gap-4 text-sm text-zinc-300">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={narrate} onChange={(e) => setNarrate(e.target.checked)} /> Voice-over
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={music} onChange={(e) => setMusic(e.target.checked)} /> Music
            </label>
          </div>

          <button onClick={writeScript} disabled={writing || !topic.trim() || !!playing} className="btn w-full py-3">
            {writing ? "Writing script…" : board ? "↺ Rewrite script" : "✍️ 1 · Write script"}
          </button>
          {board && visual === "images" && (
            <button onClick={() => generateVisuals()} disabled={imagesBusy || !!playing} className="btn-ghost w-full text-sm">
              {imagesBusy ? `Generating scene images… ${imagesDone}/${imgs.length}` : `🖼️ 2 · Generate scene images (${imagesDone}/${imgs.length})`}
            </button>
          )}
          {error && <p className="text-sm text-red-300">⚠ {error}</p>}
          {visual === "images" && status?.image.includes("free") && (
            <p className="text-xs text-zinc-500">
              Free image tier is about one image per 45 s, so 4 scenes take ~3 minutes. You can preview any time; missing images
              fall back to motion graphics.
            </p>
          )}
        </aside>

        <section className="flex min-w-0 flex-col gap-4">
          <div className="card flex flex-col items-center gap-4 p-4">
            <canvas
              ref={canvasRef}
              width={W}
              height={H}
              className={`rounded-xl bg-black shadow-2xl ${format === "landscape" ? "w-full max-w-4xl" : "h-[560px] w-auto"}`}
            />
            <div className="h-1 w-full max-w-4xl overflow-hidden rounded bg-white/10">
              <div className="h-full bg-gradient-to-r from-brand-400 to-brand-400" style={{ width: `${progress * 100}%` }} />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {playing ? (
                <button onClick={stop} className="btn-ghost">
                  ■ Stop {playing === "record" ? "recording" : "preview"}
                </button>
              ) : (
                <>
                  <button onClick={() => play(false)} disabled={!board || preparing} className="btn">
                    {preparing ? "Preparing voice-over…" : "▶ 3 · Play preview"}
                  </button>
                  <button onClick={() => play(true)} disabled={!board || preparing} className="btn-ghost">
                    ⏺ 4 · Export video{totalSeconds ? ` (${totalSeconds}s)` : ""}
                  </button>
                </>
              )}
              {exportUrl && (
                <a href={exportUrl} download={`${(board?.title ?? "video").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "video"}.webm`} className="btn-ghost text-emerald-300">
                  ⬇ Download .webm
                </a>
              )}
            </div>
            {playing === "record" && (
              <p className="text-xs text-amber-300">Recording in real time; keep this tab visible until it finishes.</p>
            )}
            {exportUrl && (
              <p className="text-xs text-zinc-500">
                {voiceInExport
                  ? "The exported file includes visuals, captions, AI voice-over and music."
                  : "The exported file has visuals, captions and music. The browser voice can't be recorded; enable the natural Groq voice to include voice-over."}
              </p>
            )}
          </div>

          {board && (
            <div className="card p-4">
              <h2 className="label">Storyboard · {board.title} (edit any line, then replay)</h2>
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {board.scenes.map((s, i) => {
                  const st = imgs[i];
                  return (
                    <div key={i} className="rounded-xl border border-white/10 bg-black/20 p-3">
                      <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
                        <span>
                          Scene {i + 1} {s.emoji}
                        </span>
                        {visual === "images" && st && (
                          <span
                            className={
                              st.status === "done" ? "text-emerald-400" : st.status === "error" ? "text-red-300" : "text-zinc-400"
                            }
                          >
                            {st.status === "done"
                              ? "✓ image"
                              : st.status === "loading"
                                ? "generating…"
                                : st.status === "waiting"
                                  ? `queued ${st.wait}s`
                                  : st.status === "error"
                                    ? "failed (motion fallback)"
                                    : "no image yet"}
                          </span>
                        )}
                      </div>
                      <input
                        value={s.headline}
                        onChange={(e) => editScene(i, { headline: e.target.value })}
                        className="w-full bg-transparent text-sm font-semibold text-white outline-none"
                      />
                      <textarea
                        value={s.narration}
                        rows={2}
                        onChange={(e) => editScene(i, { narration: e.target.value })}
                        className="mt-1 w-full resize-none bg-transparent text-xs text-zinc-300 outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </DemoShell>
  );
}
