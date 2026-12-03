"use client";

// Phone sounds generated with the Web Audio API (no audio files needed).

/** Indian-style ringback ("tring-tring ... pause"), heard by the caller while the line rings. Returns a stop function. */
export function playRingback(): () => void {
  return loopPattern([400, 450], [0.4, 0.2, 0.4, 2.0], 0.06);
}

/** Phone ringtone, heard when the AI calls the customer. */
export function playRingtone(): () => void {
  return loopPattern([880, 1320], [0.15, 0.08, 0.15, 0.08, 0.15, 1.2], 0.08);
}

function loopPattern(freqs: number[], pattern: number[], volume: number): () => void {
  if (typeof window === "undefined") return () => {};
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);
  const oscs = freqs.map((f) => {
    const o = ctx.createOscillator();
    o.frequency.value = f;
    o.connect(gain);
    o.start();
    return o;
  });

  const cycle = pattern.reduce((a, b) => a + b, 0);
  let t = ctx.currentTime + 0.05;
  const schedule = () => {
    while (t < ctx.currentTime + 4) {
      let at = t;
      pattern.forEach((dur, i) => {
        gain.gain.setValueAtTime(i % 2 === 0 ? volume : 0, at);
        at += dur;
      });
      t += cycle;
    }
  };
  schedule();
  const timer = setInterval(schedule, 1000);

  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    gain.gain.cancelScheduledValues(0);
    gain.gain.value = 0;
    oscs.forEach((o) => o.stop());
    ctx.close();
  };
}

/** Short "call connected" / "call ended" beep. */
export function beep(freq = 620, duration = 0.18) {
  if (typeof window === "undefined" || !window.AudioContext) return;
  const ctx = new AudioContext();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = freq;
  g.gain.value = 0.07;
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + duration);
  o.onended = () => ctx.close();
}
