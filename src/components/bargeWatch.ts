"use client";

// Barge-in for calls that don't use AssemblyAI streaming (e.g. Telugu, which is transcribed by Whisper after
// each turn). While the agent speaks, this watches the mic and calls `onBarge` as soon as the caller starts
// talking, so the agent can stop and listen.
//
//  1. Browser speech recognition (Chrome, Edge), when available for the language: fires once the caller has
//     said two real words that are not the agent's own words coming back through the speakers.
//  2. Otherwise a voice detector: fires on sustained human voice (a voice-like pitch for most of 0.6 s,
//     clearly louder than the room), which taps, knocks and door slams don't trigger.

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Is `heard` mostly the agent's own words (its voice picked up by the mic)? */
export function isEchoOf(heard: string, agentLine: string) {
  const words = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 1);
  const heardWords = words(heard);
  if (!heardWords.length) return true;
  const agentWords = new Set(words(agentLine));
  return heardWords.filter((w) => agentWords.has(w)).length / heardWords.length >= 0.6;
}

/** How strongly a frame repeats at a human voice pitch (80-400 Hz), 0..1. */
function voicePeriodicity(buf: Float32Array, sampleRate: number) {
  const minLag = Math.floor(sampleRate / 400);
  const maxLag = Math.min(buf.length >> 1, Math.floor(sampleRate / 80));
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag += 2) {
    let sum = 0;
    let a = 0;
    let b = 0;
    for (let i = 0; i + lag < buf.length; i++) {
      sum += buf[i] * buf[i + lag];
      a += buf[i] * buf[i];
      b += buf[i + lag] * buf[i + lag];
    }
    if (a > 1e-7 && b > 1e-7) best = Math.max(best, sum / Math.sqrt(a * b));
  }
  return best;
}

/**
 * Starts watching. Returns a function that stops watching (call it when the agent finishes speaking).
 * `onBarge(heardSoFar)` gets the words recognised so far ("" when only the voice detector was used).
 */
export function watchBargeIn(opts: {
  lang: string;
  agentText: string;
  /** The caller's usual voice level, once known: much quieter voices (TV, people nearby) are ignored. */
  clientLevel?: number | null;
  onBarge: (heardSoFar: string) => void;
}): () => void {
  let loudNow = 0; // the latest mic level from the voice detector
  const loudEnough = () => !opts.clientLevel || loudNow >= opts.clientLevel * 0.5;
  let stopped = false;
  const cleanups: (() => void)[] = [];
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cleanups.forEach((c) => {
      try {
        c();
      } catch {}
    });
  };
  const fire = (heard: string) => {
    if (stopped) return;
    stop();
    opts.onBarge(heard);
  };

  // 1) Browser speech recognition, with the echo check.
  const w = typeof window !== "undefined" ? (window as any) : null;
  const Ctor = w?.SpeechRecognition || w?.webkitSpeechRecognition;
  let recognitionWorks = false;
  if (Ctor) {
    try {
      const rec = new Ctor();
      rec.lang = opts.lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e: any) => {
        recognitionWorks = true;
        let text = "";
        for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
        text = text.trim();
        const words = text.split(/\s+/).filter(Boolean);
        if (words.length >= 2 && !isEchoOf(text, opts.agentText) && loudEnough()) fire(text);
      };
      rec.onerror = () => {};
      rec.onend = () => {
        if (!stopped) {
          try {
            rec.start();
          } catch {}
        }
      };
      rec.start();
      cleanups.push(() => rec.abort());
    } catch {}
  }

  // 2) Voice detector (also a backup when recognition gives nothing).
  (async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    } catch {
      return;
    }
    if (stopped) return stream.getTracks().forEach((t) => t.stop());
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const highpass = new BiquadFilterNode(ctx, { type: "highpass", frequency: 90, Q: 0.7 });
    const lowpass = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 4000, Q: 0.7 });
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(highpass).connect(lowpass).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let floor = 0.003;
    const recent: number[] = [];
    const startedAt = performance.now();
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      loudNow = Math.max(rms, loudNow * 0.85); // short hold, so a word's level carries over a pause
      // Well above the room (and the quieter echo of the agent), and close to the caller's own voice once known.
      const threshold = Math.max(0.012, floor * 4, (opts.clientLevel ?? 0) * 0.5);
      if (rms < threshold) floor = Math.min(0.02, floor * 0.92 + rms * 0.08);
      const voiced = rms > threshold && voicePeriodicity(buf, ctx.sampleRate) > 0.6;
      recent.push(voiced ? 1 : 0);
      if (recent.length > 12) recent.shift();
      // Recognition is working: let it decide (it can tell the caller from the agent's echo).
      if (recognitionWorks) return;
      // Give recognition a moment to start; then 8 of the last 12 frames (≈0.4 of 0.6 s) must be voice.
      if (performance.now() - startedAt > 700 && recent.reduce((n, v) => n + v, 0) >= 8) fire("");
    }, 50);
    const release = () => {
      clearInterval(timer);
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    };
    if (stopped) release(); // the agent finished while the mic was opening
    else cleanups.push(release);
  })();

  return stop;
}
