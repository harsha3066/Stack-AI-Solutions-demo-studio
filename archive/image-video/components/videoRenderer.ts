"use client";

// Canvas renderer for the animated video demo: Ken Burns motion on AI images (or animated
// motion-graphics backgrounds), kinetic headlines, word-by-word captions, crossfades and an end card.
// Everything runs in the browser, so it is free and instant. The same storyboard could later be
// sent to a text-to-video model (Veo, Kling, Runway, Luma...) for fully generated footage.

export type RenderScene = { headline: string; narration: string; emoji: string; image?: HTMLImageElement | null };
export type Timeline = { starts: number[]; durations: number[]; total: number };

export const FADE = 0.7;
export const END_CARD = 3.2;

const PALETTES: [string, string][] = [
  ["#4f46e5", "#06b6d4"],
  ["#7c3aed", "#ec4899"],
  ["#0284c7", "#22c55e"],
  ["#ea580c", "#e11d48"],
  ["#0d9488", "#6366f1"],
  ["#c026d3", "#f59e0b"],
];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

/** `minDurations` (seconds per scene) stretches scenes to fit pre-recorded voice-over clips. */
export function buildTimeline(scenes: RenderScene[], minDurations: number[] = []): Timeline {
  const durations = scenes.map((s, i) => {
    const words = s.narration.split(/\s+/).filter(Boolean).length;
    return Math.max(Math.min(9, Math.max(3.8, words / 2.5 + 1.4)), minDurations[i] ?? 0);
  });
  const starts: number[] = [];
  let acc = 0;
  for (const d of durations) {
    starts.push(acc);
    acc += d;
  }
  return { starts, durations, total: acc + END_CARD };
}

export function sceneAt(tl: Timeline, t: number) {
  for (let i = tl.starts.length - 1; i >= 0; i--) if (t >= tl.starts[i]) return i;
  return 0;
}

function wrapWords(ctx: CanvasRenderingContext2D, words: string[], maxWidth: number) {
  const lines: string[][] = [];
  let line: string[] = [];
  for (const w of words) {
    const test = [...line, w].join(" ");
    if (line.length && ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = [w];
    } else line.push(w);
  }
  if (line.length) lines.push(line);
  return lines;
}

function drawMotionBackground(ctx: CanvasRenderingContext2D, W: number, H: number, index: number, local: number) {
  const [a, b] = PALETTES[index % PALETTES.length];
  const angle = local * 0.15 + index;
  const g = ctx.createLinearGradient(
    W / 2 + Math.cos(angle) * W * 0.6,
    H / 2 + Math.sin(angle) * H * 0.6,
    W / 2 - Math.cos(angle) * W * 0.6,
    H / 2 - Math.sin(angle) * H * 0.6,
  );
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Drifting soft circles
  for (let k = 0; k < 7; k++) {
    const seed = index * 13 + k * 7;
    const r = (0.08 + ((seed * 37) % 10) / 60) * Math.max(W, H);
    const x = ((((seed * 53) % 100) / 100) * W + local * (20 + k * 6)) % (W + r * 2) - r;
    const y = (((seed * 29) % 100) / 100) * H + Math.sin(local * 0.8 + k) * 20;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.05 + (k % 3) * 0.025})`;
    ctx.fill();
  }
}

function drawImageKenBurns(ctx: CanvasRenderingContext2D, W: number, H: number, img: HTMLImageElement, index: number, p: number) {
  const zoom = 1.04 + 0.12 * p;
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dir = index % 2 === 0 ? 1 : -1;
  const x = (W - dw) / 2 + dir * (p - 0.5) * (dw - W) * 0.8;
  const y = (H - dh) / 2 + (index % 3 === 0 ? -1 : 1) * (p - 0.5) * (dh - H) * 0.5;
  ctx.drawImage(img, x, y, dw, dh);
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  scene: RenderScene,
  index: number,
  local: number,
  duration: number,
  alpha: number,
  font: string,
) {
  const portrait = H > W;
  const p = clamp01(local / duration);
  ctx.save();
  ctx.globalAlpha = alpha;

  if (scene.image) {
    drawImageKenBurns(ctx, W, H, scene.image, index, p);
  } else {
    drawMotionBackground(ctx, W, H, index, local);
    // Big bouncing emoji as the "hero" of a motion-graphics scene
    const pop = easeOut(local / 0.7);
    const bob = Math.sin(local * 2.2) * H * 0.012;
    const size = (portrait ? W * 0.32 : H * 0.3) * (0.6 + 0.4 * pop);
    ctx.globalAlpha = alpha * pop;
    ctx.font = `${size}px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(scene.emoji || "✨", W / 2, (portrait ? H * 0.34 : H * 0.36) + bob);
    ctx.globalAlpha = alpha;
  }

  // Bottom shade for legible text
  const shade = ctx.createLinearGradient(0, H * 0.4, 0, H);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.82)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // Headline: slides up and fades in
  const hp = easeOut((local - 0.15) / 0.7);
  const headSize = portrait ? W * 0.085 : H * 0.085;
  ctx.font = `700 ${headSize}px ${font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const margin = portrait ? W * 0.08 : W * 0.06;
  const maxW = W - margin * 2;
  const headLines = wrapWords(ctx, scene.headline.split(/\s+/), maxW);
  const capSize = headSize * 0.46;
  ctx.font = `500 ${capSize}px ${font}`;
  const words = scene.narration.split(/\s+/).filter(Boolean);
  const capLines = wrapWords(ctx, words, maxW);
  const capBlock = capLines.length * capSize * 1.35;
  const bottom = H - (portrait ? H * 0.1 : H * 0.09);
  let y = bottom - capBlock - headSize * 0.6 - (headLines.length - 1) * headSize * 1.1;

  ctx.globalAlpha = alpha * hp;
  ctx.font = `700 ${headSize}px ${font}`;
  ctx.fillStyle = "#ffffff";
  for (const line of headLines) {
    ctx.fillText(line.join(" "), margin, y + (1 - hp) * 30);
    y += headSize * 1.1;
  }

  // Accent bar
  const [a, b] = PALETTES[index % PALETTES.length];
  const bar = ctx.createLinearGradient(margin, 0, margin + maxW * 0.25, 0);
  bar.addColorStop(0, a);
  bar.addColorStop(1, b);
  ctx.fillStyle = bar;
  ctx.fillRect(margin, y - headSize * 0.62, maxW * 0.18 * easeOut((local - 0.4) / 0.6), Math.max(4, headSize * 0.07));

  // Caption: words light up as they are "spoken"
  const spoken = Math.floor(words.length * clamp01((local - 0.5) / Math.max(1, duration - 1.4)));
  ctx.font = `500 ${capSize}px ${font}`;
  let cy = y + capSize * 0.5;
  let n = 0;
  ctx.globalAlpha = alpha * easeOut((local - 0.35) / 0.5);
  for (const line of capLines) {
    let x = margin;
    for (const w of line) {
      ctx.fillStyle = n < spoken ? "rgba(255,255,255,0.97)" : "rgba(255,255,255,0.45)";
      ctx.fillText(w, x, cy);
      x += ctx.measureText(`${w} `).width;
      n++;
    }
    cy += capSize * 1.35;
  }
  ctx.restore();
}

function drawEndCard(ctx: CanvasRenderingContext2D, W: number, H: number, local: number, brand: string, tagline: string, font: string) {
  const alpha = easeOut(local / FADE);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#070a13";
  ctx.fillRect(0, 0, W, H);
  drawMotionBackground(ctx, W, H, 0, local);
  ctx.fillStyle = "rgba(7,10,19,0.55)";
  ctx.fillRect(0, 0, W, H);
  const portrait = H > W;
  const size = portrait ? W * 0.1 : H * 0.1;
  const s = 0.9 + 0.1 * easeOut(local / 1.2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.font = `800 ${size * s}px ${font}`;
  ctx.fillText(brand, W / 2, H / 2 - size * 0.3);
  ctx.globalAlpha = alpha * easeOut((local - 0.5) / 0.8);
  ctx.font = `500 ${size * 0.38}px ${font}`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillText(tagline, W / 2, H / 2 + size * 0.55);
  ctx.restore();
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  scenes: RenderScene[],
  tl: Timeline,
  t: number,
  opts: { brand: string; tagline: string; font: string },
) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  if (!scenes.length) return;

  const endStart = tl.total - END_CARD;
  if (t >= endStart) {
    const last = scenes.length - 1;
    drawScene(ctx, W, H, scenes[last], last, tl.durations[last], tl.durations[last], 1, opts.font);
    drawEndCard(ctx, W, H, t - endStart, opts.brand, opts.tagline, opts.font);
  } else {
    const i = sceneAt(tl, t);
    const local = t - tl.starts[i];
    if (i > 0 && local < FADE) {
      drawScene(ctx, W, H, scenes[i - 1], i - 1, tl.durations[i - 1] + local, tl.durations[i - 1], 1, opts.font);
      drawScene(ctx, W, H, scenes[i], i, local, tl.durations[i], easeOut(local / FADE), opts.font);
    } else {
      drawScene(ctx, W, H, scenes[i], i, local, tl.durations[i], 1, opts.font);
    }
  }

  // Brand watermark + progress bar
  const portrait = H > W;
  const wm = portrait ? W * 0.032 : H * 0.03;
  ctx.save();
  ctx.font = `600 ${wm}px ${opts.font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  if (t < endStart) ctx.fillText(opts.brand, wm * 1.4, wm * 1.4);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(0, H - 5, W, 5);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(0, H - 5, W * clamp01(t / tl.total), 5);
  ctx.restore();
}

/** Soft ambient background music (synthesised, royalty-free). Returns a stop function. */
export function startMusic(ctx: AudioContext, destinations: AudioNode[]): () => void {
  const chords = [
    [261.63, 329.63, 392.0],
    [220.0, 261.63, 329.63],
    [174.61, 220.0, 261.63],
    [196.0, 246.94, 293.66],
  ];
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 1.5);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  filter.connect(master);
  destinations.forEach((d) => master.connect(d));

  const len = 2.4;
  let next = ctx.currentTime + 0.05;
  let n = 0;
  const schedule = () => {
    while (next < ctx.currentTime + 3) {
      const chord = chords[n % chords.length];
      [...chord, chord[0] / 2].forEach((f, k) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = k === 3 ? "sine" : "triangle";
        o.frequency.value = f;
        g.gain.setValueAtTime(0, next);
        g.gain.linearRampToValueAtTime(k === 3 ? 0.5 : 0.22, next + 0.5);
        g.gain.linearRampToValueAtTime(0, next + len + 0.4);
        o.connect(g).connect(filter);
        o.start(next);
        o.stop(next + len + 0.5);
      });
      // light arpeggio
      chord.forEach((f, k) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = f * 2;
        const at = next + 0.3 + k * 0.6;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.12, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
        o.connect(g).connect(filter);
        o.start(at);
        o.stop(at + 1);
      });
      next += len;
      n++;
    }
  };
  schedule();
  const timer = setInterval(schedule, 500);
  return () => {
    clearInterval(timer);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
  };
}
