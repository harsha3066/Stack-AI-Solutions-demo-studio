"use client";

// Dictation for the chat box: words appear live while you speak, then the text is refined.
//  - Live words: the browser's speech recognition (Chrome / Edge), continuous with interim results.
//  - Final text: the same audio is recorded and sent to Groq Whisper (/api/stt), which is more
//    accurate and detects Hindi, Telugu, Tamil… automatically. If Whisper isn't available, the
//    live text is kept as the final text.
// Stops by itself after ~2.5 s of silence, or when stop() is called.

import { useCallback, useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
function getRecognitionCtor(): (new () => any) | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function pickMime() {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

const SILENCE_STOP_MS = 2500;
const MAX_MS = 60_000;

export type DictationPhase = "idle" | "listening" | "finishing";

export function useDictation(opts: { lang?: string; useWhisper: boolean }) {
  const [phase, setPhase] = useState<DictationPhase>("idle");
  const [liveText, setLiveText] = useState("");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const stopRef = useRef<(() => void) | null>(null);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  /** Starts listening. Resolves with the final text ("" if nothing was said or it was cancelled). */
  const start = useCallback(async (): Promise<string> => {
    if (stopRef.current) return "";
    setError(null);
    setLiveText("");
    const Recognition = getRecognitionCtor();
    const canRecord = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
    const wantWhisper = optsRef.current.useWhisper && canRecord;
    if (!Recognition && !wantWhisper) {
      setError("This browser can't do voice typing by itself. A GROQ_API_KEY enables Whisper, which works in every browser.");
      return "";
    }

    // ---- microphone + recorder (for Whisper and the level meter) ----
    let stream: MediaStream | null = null;
    if (canRecord) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (err) {
        const name = (err as DOMException)?.name;
        setError(
          name === "NotAllowedError"
            ? "Microphone access is blocked. Allow it from the 🔒 icon in the address bar, then try again."
            : "No microphone was found.",
        );
        return "";
      }
    }

    setPhase("listening");
    const chunks: Blob[] = [];
    let recorder: MediaRecorder | null = null;
    if (stream && wantWhisper) {
      const mimeType = pickMime();
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.start(200);
    }

    // Level meter (so the user can see the mic is hearing them)
    let ctx: AudioContext | null = null;
    let meter: ReturnType<typeof setInterval> | null = null;
    if (stream) {
      ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      meter = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 12));
      }, 80);
    }

    return new Promise<string>((resolve) => {
      let finalText = "";
      let interimText = "";
      let done = false;
      let rec: any = null;
      let silenceTimer: ReturnType<typeof setTimeout> | null = null;
      const hardStop = setTimeout(() => finish(true), MAX_MS);

      const armSilenceTimer = () => {
        if (silenceTimer) clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => finish(true), SILENCE_STOP_MS);
      };

      const cleanupAudio = () => {
        if (meter) clearInterval(meter);
        setLevel(0);
        stream?.getTracks().forEach((t) => t.stop());
        ctx?.close().catch(() => {});
      };

      async function finish(keep: boolean) {
        if (done) return;
        done = true;
        clearTimeout(hardStop);
        if (silenceTimer) clearTimeout(silenceTimer);
        stopRef.current = null;
        try {
          rec?.stop();
        } catch {}
        const live = `${finalText} ${interimText}`.replace(/\s+/g, " ").trim();

        if (!keep) {
          if (recorder && recorder.state !== "inactive") recorder.stop();
          cleanupAudio();
          setPhase("idle");
          setLiveText("");
          return resolve("");
        }

        if (!recorder) {
          cleanupAudio();
          setPhase("idle");
          return resolve(live);
        }

        // Refine with Whisper once the recording is complete.
        setPhase("finishing");
        const rec2 = recorder;
        await new Promise<void>((r) => {
          rec2.onstop = () => r();
          if (rec2.state !== "inactive") rec2.stop();
          else r();
        });
        cleanupAudio();
        let text = live;
        try {
          const blob = new Blob(chunks, { type: rec2.mimeType || "audio/webm" });
          if (blob.size > 2000) {
            const form = new FormData();
            form.append("audio", blob);
            form.append("language", optsRef.current.lang || "auto"); // the language picked next to the mic
            const res = await fetch("/api/stt", { method: "POST", body: form });
            const data = await res.json().catch(() => ({}));
            if (res.ok && typeof data.text === "string" && data.text.trim()) text = data.text.trim();
            else if (!res.ok && !live) setError(data?.error || "Couldn't turn the recording into text.");
          }
        } catch {
          // keep the live text
        }
        setPhase("idle");
        setLiveText(text);
        resolve(text);
      }

      stopRef.current = () => finish(true);

      // ---- live recognition ----
      if (Recognition) {
        try {
          rec = new Recognition();
          rec.lang = optsRef.current.lang || "en-IN";
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (e: any) => {
            let fin = "";
            let interim = "";
            for (let i = 0; i < e.results.length; i++) {
              const t = e.results[i][0].transcript;
              if (e.results[i].isFinal) fin += t;
              else interim += t;
            }
            finalText = fin;
            interimText = interim;
            setLiveText(`${fin} ${interim}`.replace(/\s+/g, " ").trim());
            armSilenceTimer();
          };
          rec.onerror = (e: any) => {
            if (e.error === "not-allowed" || e.error === "service-not-allowed") {
              if (!recorder) {
                setError("Microphone access is blocked. Allow it from the 🔒 icon in the address bar, then try again.");
                finish(false);
              }
            } else if (e.error === "network" && !recorder) {
              setError("Live voice typing needs an internet connection.");
              finish(false);
            }
            // "no-speech" / "aborted": handled by the timers
          };
          // Chrome ends continuous recognition on its own after a while; restart it until we finish.
          rec.onend = () => {
            if (!done) {
              try {
                rec.start();
              } catch {}
            }
          };
          rec.start();
        } catch {
          rec = null;
        }
      }

      // Without live recognition we can't tell when speech ends from words, so give the user
      // a generous window; they can tap ■ to finish sooner.
      if (!rec) silenceTimer = setTimeout(() => finish(true), 12_000);
      else silenceTimer = setTimeout(() => finish(true), 8_000); // nothing said at all
    });
  }, []);

  /** Finish now and keep what was said. */
  const stop = useCallback(() => stopRef.current?.(), []);

  useEffect(() => () => stopRef.current?.(), []);

  return { start, stop, phase, liveText, level, error, clearError: () => setError(null) };
}
