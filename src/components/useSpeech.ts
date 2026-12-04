"use client";

// Speech in and out for the voice demos.
//
// Listening:  with a Groq key, the mic is recorded (MediaRecorder) with simple voice-activity detection
//             (stops ~0.9 s after you finish talking) and transcribed by Whisper on the server. Works in
//             any modern browser. Without a key it falls back to the browser's Web Speech API (Chrome/Edge).
// Speaking:   with a server voice (Sarvam AI or Azure Speech key; Groq Orpheus for English) every browser
//             plays the same natural voice. Otherwise the best built-in voice of the browser is used:
//             Edge "Natural" voices, Chrome's Google voices, or the system voices in Firefox and Safari.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TurnGate, turnLevel } from "./turnGate";
import { splitForSpeech } from "./speechText";
import { type VoiceGender, isNaturalVoice, pickVoice } from "./voicePick";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Recognition = any;
export type { VoiceGender };
export type SpeechEngines = {
  stt: "whisper" | "browser" | "assemblyai";
  tts: "natural" | "browser";
  /** Name of the server voice provider when tts is "natural" (Sarvam, Azure or Groq). */
  ttsProvider: string | null;
  /** Language being spoken, e.g. "te-IN". */
  lang: string;
  /** Browser voice in use, and whether it sounds natural (Edge neural or Chrome's Google voices). */
  browserVoice: string | null;
  browserVoiceNatural: boolean;
};

function getRecognitionCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const noopSubscribe = () => () => {};

// ---- Shared (module-level) server-speech availability ----
type SpeechCaps = { stt: boolean; tts: { name: string; languages: string[] } | null };
let statusPromise: Promise<SpeechCaps> | null = null;
function serverSpeechAvailable() {
  statusPromise ??= fetch("/api/status")
    .then((r) => r.json())
    .then((s) => ({
      stt: !!s?.serverSpeech,
      tts: s?.tts && Array.isArray(s.tts.languages) ? { name: String(s.tts.name), languages: s.tts.languages.map(String) } : null,
    }))
    .catch(() => ({ stt: false, tts: null }));
  return statusPromise;
}
let naturalVoiceDisabled: string | null = null; // reason, once the TTS endpoint refuses

/**
 * How strongly a frame repeats at a human voice pitch (80-400 Hz), 0..1. Voiced speech is periodic;
 * taps, knocks, door slams and rustling are not, so they score low.
 */
function voicePeriodicity(buf: Float32Array, sampleRate: number) {
  const minLag = Math.floor(sampleRate / 400);
  const maxLag = Math.min(buf.length >> 1, Math.floor(sampleRate / 80));
  let best = 0;
  // Normalized autocorrelation (1 = perfectly repeating). Step 2 keeps it cheap enough for every 50 ms.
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

function pickMime() {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

/** `scenarioId` (optional) lets Whisper use that business's vocabulary (names, places, terms). */
export function useSpeech(lang: string, gender: VoiceGender = "female", scenarioId?: string) {
  const [interim, setInterim] = useState("");
  const [level, setLevel] = useState(0);
  const [caps, setCaps] = useState<SpeechCaps>({ stt: false, tts: null });
  const [browserVoice, setBrowserVoice] = useState<{ name: string; natural: boolean } | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const browserStt = useSyncExternalStore(noopSubscribe, () => !!getRecognitionCtor(), () => true);
  const canRecord = useSyncExternalStore(
    noopSubscribe,
    () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
    () => true,
  );

  const recRef = useRef<Recognition | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const micRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const cancelListenRef = useRef<(() => void) | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakTokenRef = useRef(0);
  const gateRef = useRef(new TurnGate()); // learns the client's voice level; ignores much quieter (background) voices

  useEffect(() => {
    serverSpeechAvailable().then(setCaps);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const load = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
      const v = pickVoice(voicesRef.current, lang, gender);
      setBrowserVoice(v ? { name: v.name, natural: isNaturalVoice(v) } : null);
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, [lang, gender]);

  const useWhisper = caps.stt && canRecord;
  const naturalVoice = !!caps.tts && caps.tts.languages.includes(lang) && !naturalVoiceDisabled;
  const ttsName = caps.tts?.name ?? null;
  const engines: SpeechEngines = {
    stt: useWhisper ? "whisper" : "browser",
    tts: naturalVoice ? "natural" : "browser",
    ttsProvider: naturalVoice ? ttsName : null,
    lang,
    browserVoice: browserVoice?.name ?? null,
    browserVoiceNatural: !!browserVoice?.natural,
  };

  // ---------- Listening ----------

  const listenBrowser = useCallback(
    () =>
      new Promise<string>((resolve, reject) => {
        const Ctor = getRecognitionCtor();
        if (!Ctor) return reject(new Error("This browser can't recognise speech by itself. Add a GROQ_API_KEY to use Whisper, which works in every browser."));
        recRef.current?.abort();
        const rec = new Ctor();
        rec.lang = lang;
        rec.interimResults = true;
        rec.continuous = false;
        let finalText = "";
        let settled = false;
        rec.onresult = (e: any) => {
          let text = "";
          for (let i = 0; i < e.results.length; i++) {
            text += e.results[i][0].transcript;
            if (e.results[i].isFinal) finalText = text;
          }
          setInterim(text);
        };
        rec.onerror = (e: any) => {
          if (settled || e.error === "no-speech" || e.error === "aborted") return;
          settled = true;
          setInterim("");
          reject(new Error(e.error === "not-allowed" ? "Microphone permission was blocked." : `Speech error: ${e.error}`));
        };
        rec.onend = () => {
          if (settled) return;
          settled = true;
          setInterim("");
          resolve(finalText.trim());
        };
        recRef.current = rec;
        cancelListenRef.current = () => rec.abort();
        rec.start();
      }),
    [lang],
  );

  const getMic = useCallback(async () => {
    if (micRef.current?.getAudioTracks().some((t) => t.readyState === "live")) return micRef.current;
    try {
      micRef.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      const name = (err as DOMException)?.name;
      throw new Error(name === "NotAllowedError" ? "Microphone permission was blocked." : "No microphone was found.");
    }
    return micRef.current;
  }, []);

  const listenWhisper = useCallback(async () => {
    const stream = await getMic();
    if (!ctxRef.current || ctxRef.current.state === "closed") ctxRef.current = new AudioContext();
    const ctx = ctxRef.current;
    // resume() can hang without a recent click; don't let that block listening.
    if (ctx.state === "suspended") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 800))]);
    const source = ctx.createMediaStreamSource(stream);
    // Analyse only the speech band: cuts door thumps, knocks and hum (high-pass) and hiss (low-pass).
    const highpass = new BiquadFilterNode(ctx, { type: "highpass", frequency: 90, Q: 0.7 });
    const lowpass = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 4000, Q: 0.7 });
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(highpass).connect(lowpass).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const mimeType = pickMime();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.start(100);

    return new Promise<string>((resolve, reject) => {
      let speaking = false;
      let speechMs = 0;
      let silenceMs = 0;
      let elapsed = 0;
      let floor = 0.003;
      let done = false;
      const voicedLevels: number[] = []; // loudness of voiced frames in this turn, for the background-voice check
      const recentVoiced: number[] = []; // 1/0 for the last 8 frames (400 ms)
      // Live captions from the browser's recognizer (Chrome/Edge). They also tell us the person is
      // talking even when their mic is too quiet for the volume check, and keep the turn open
      // while words are still arriving (natural pauses between sentences).
      let liveText = "";
      let lastWordAt = -1;
      let rec: Recognition | null = null;
      const Ctor = getRecognitionCtor();
      if (Ctor && lang !== "auto") {
        try {
          rec = new Ctor();
          rec.lang = lang;
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (e: any) => {
            let text = "";
            for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
            liveText = text.trim();
            lastWordAt = elapsed;
            if (liveText) {
              speaking = true;
              setInterim(liveText);
            }
          };
          rec.onerror = () => {};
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

      const finish = (send: boolean) => {
        if (done) return;
        done = true;
        clearInterval(timer);
        source.disconnect();
        cancelListenRef.current = null;
        setLevel(0);
        try {
          rec?.abort();
        } catch {}
        recorder.onstop = async () => {
          if (!send) {
            setInterim("");
            return resolve("");
          }
          // A turn far quieter than the client's own voice is background (TV, people nearby): skip it.
          const level = turnLevel(voicedLevels);
          if (gateRef.current.clientLevel !== null && level < gateRef.current.clientLevel * 0.35) {
            setInterim("");
            return resolve("");
          }
          setInterim(liveText ? `${liveText} …` : "Transcribing…");
          try {
            const form = new FormData();
            form.append("audio", new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
            form.append("language", lang);
            if (scenarioId) form.append("scenarioId", scenarioId);
            const res = await fetch("/api/stt", { method: "POST", body: form });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              if (liveText) return resolve(liveText); // fall back to the live captions
              throw new Error(data?.error || `Transcription failed (${res.status})`);
            }
            const text = String(data.text ?? "").trim() || liveText;
            // Filler sounds ("hmm") or noise transcribed as nothing are not a turn.
            resolve(text && gateRef.current.check(text, undefined, level).accept ? text : "");
          } catch (err) {
            reject(err);
          } finally {
            setInterim("");
          }
        };
        if (recorder.state !== "inactive") recorder.stop();
        else recorder.onstop?.call(recorder, new Event("stop"));
      };

      const END_SILENCE_MS = 1500; // pause that ends a turn (short pauses between sentences are fine)
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        setLevel(Math.min(1, rms * 12));
        elapsed += 50;
        // Background-noise level is learned only from quiet moments, so speaking right away
        // (before any silence) can't push the speech threshold out of reach.
        const threshold = Math.max(0.006, floor * 3);
        if (rms < threshold) floor = Math.min(0.02, floor * 0.92 + rms * 0.08);
        // Voiced = loud enough AND repeating at a human pitch (80-400 Hz). Taps, knocks and door slams are
        // loud but not voiced; steady music is usually less periodic than a voice. Tuned on recorded test clips.
        const voiced = rms > threshold && voicePeriodicity(buf, ctx.sampleRate) > 0.6;
        recentVoiced.push(voiced ? 1 : 0);
        if (recentVoiced.length > 8) recentVoiced.shift();
        if (voiced) {
          voicedLevels.push(rms);
          speechMs += 50;
          silenceMs = 0;
          // Someone is talking once 5 of the last 8 frames (250 ms within 400 ms) are voice: longer than any knock.
          if (recentVoiced.reduce((n, v) => n + v, 0) >= 5) speaking = true;
        } else if (speaking) {
          silenceMs += 50;
        } else {
          speechMs = Math.max(0, speechMs - 50);
        }
        const wordsStill = lastWordAt >= 0 && elapsed - lastWordAt < END_SILENCE_MS;
        const quiet = silenceMs >= END_SILENCE_MS || (lastWordAt >= 0 && elapsed - lastWordAt >= END_SILENCE_MS + 300);
        if (speaking && ((quiet && !wordsStill) || elapsed > 30_000)) finish(true);
        else if (!speaking && elapsed > 9_000) finish(false); // nobody spoke
      }, 50);

      cancelListenRef.current = () => finish(false);
    });
  }, [getMic, lang, scenarioId]);

  /** Listen for one utterance. Resolves with the final text ("" if nothing was heard). */
  const listen = useCallback(() => (useWhisper ? listenWhisper() : listenBrowser()), [useWhisper, listenWhisper, listenBrowser]);

  // ---------- Speaking ----------

  /**
   * `onProgress` receives how much of the text has been spoken (0..1), so the transcript can show the words
   * as they are said. It uses the voice's word-boundary events when the browser sends them, and otherwise an
   * estimate from the speaking speed (Chrome's online Google voices send no word events).
   */
  const speakBrowser = useCallback(
    async (text: string, onProgress?: (fraction: number) => void) => {
      if (typeof window === "undefined" || !window.speechSynthesis || !text.trim()) return onProgress?.(1);
      const voice = pickVoice(voicesRef.current, lang, gender);
      // No voice for this language in this browser: don't read it out in a wrong-language voice; the text is shown.
      if (!voice && !lang.startsWith("en")) return onProgress?.(1);
      window.speechSynthesis.cancel();
      const token = speakTokenRef.current;
      const parts = splitForSpeech(text);
      const total = parts.reduce((n, p) => n + p.length + 1, 0);
      const CHARS_PER_SECOND = 14; // typical speaking speed at rate 1.03
      let done = 0;
      // Speak sentence by sentence: Chrome's online voices stop after ~15 seconds of continuous speech,
      // and short pieces also start faster in every browser.
      for (const part of parts) {
        if (token !== speakTokenRef.current) return; // interrupted
        await new Promise<void>((resolve) => {
          const u = new SpeechSynthesisUtterance(part);
          u.lang = voice?.lang ?? lang;
          if (voice) u.voice = voice;
          u.rate = 1.03;
          let startedAt = performance.now();
          let wordEvents = false;
          const estimate = setInterval(() => {
            if (wordEvents) return;
            const chars = Math.min(part.length - 1, ((performance.now() - startedAt) / 1000) * CHARS_PER_SECOND);
            onProgress?.((done + chars) / total);
          }, 120);
          u.onstart = () => {
            startedAt = performance.now();
          };
          u.onboundary = (e) => {
            if (e.name && e.name !== "word") return;
            wordEvents = true;
            onProgress?.((done + e.charIndex + (e.charLength || 0)) / total);
          };
          const fallback = setTimeout(finish, 2500 + part.length * 110); // some browsers never fire onend
          function finish() {
            clearTimeout(fallback);
            clearInterval(estimate);
            resolve();
          }
          u.onend = u.onerror = finish;
          window.speechSynthesis.speak(u);
        });
        done += part.length + 1;
        if (token === speakTokenRef.current) onProgress?.(done / total);
      }
    },
    [lang, gender],
  );

  const stopSpeaking = useCallback(() => {
    speakTokenRef.current++;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.dispatchEvent(new Event("ended"));
    }
    audioRef.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, []);

  /** Fetch natural-voice audio for a line (null if unavailable). Exposed so the video demo can pre-load narration. */
  const fetchVoice = useCallback(
    async (text: string): Promise<Blob | null> => {
      if (!naturalVoice || !text.trim()) return null;
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, gender, lang }),
        });
        if (res.ok) return await res.blob();
        const data = await res.json().catch(() => ({}));
        if (res.status !== 429) {
          naturalVoiceDisabled = data?.error || `Natural voice unavailable (${res.status})`;
          setVoiceNotice(
            data?.code === "model_terms_required"
              ? "Groq's voice is locked until the Groq org admin accepts the Orpheus terms, so the browser voice is used."
              : `The ${ttsName ?? "server"} voice is unavailable right now (${data?.error ?? res.status}), so the browser voice is used.`,
          );
        }
      } catch {}
      return null;
    },
    [naturalVoice, gender, lang, ttsName],
  );

  /** Speaks a line. `onProgress` (0..1) follows the voice, for a live transcript. */
  const speak = useCallback(
    async (text: string, onProgress?: (fraction: number) => void) => {
      stopSpeaking();
      const token = speakTokenRef.current;
      const blob = await fetchVoice(text);
      if (token !== speakTokenRef.current) return; // interrupted while loading
      if (!blob) return speakBrowser(text, onProgress);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      // Server voice: follow the audio's playback position.
      let frame = 0;
      const follow = () => {
        if (audio.duration > 0) onProgress?.(Math.min(1, audio.currentTime / audio.duration));
        frame = requestAnimationFrame(follow);
      };
      await new Promise<void>((resolve) => {
        audio.addEventListener("ended", () => resolve(), { once: true });
        audio.addEventListener("error", () => resolve(), { once: true });
        audio.play().then(follow, () => resolve());
      });
      cancelAnimationFrame(frame);
      onProgress?.(1);
      URL.revokeObjectURL(url);
      if (audioRef.current === audio) audioRef.current = null;
    },
    [fetchVoice, speakBrowser, stopSpeaking],
  );

  /** Stops listening (drops what was heard so far) without stopping the voice. Used by the mute button. */
  const cancelListen = useCallback(() => {
    cancelListenRef.current?.();
    recRef.current?.abort();
    recRef.current = null;
    setInterim("");
    setLevel(0);
  }, []);

  const stopAll = useCallback(() => {
    cancelListenRef.current?.();
    recRef.current?.abort();
    recRef.current = null;
    stopSpeaking();
    setInterim("");
    setLevel(0);
  }, [stopSpeaking]);

  useEffect(
    () => () => {
      stopAll();
      // Release the mic and audio engine, and forget them so a remount (React dev mode, hot reload)
      // creates fresh ones instead of reusing a closed AudioContext / stopped mic.
      micRef.current?.getTracks().forEach((t) => t.stop());
      micRef.current = null;
      const ctx = ctxRef.current;
      ctxRef.current = null;
      if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
    },
    [stopAll],
  );

  return {
    listen,
    speak,
    fetchVoice,
    stopSpeaking,
    stopAll,
    cancelListen,
    interim,
    level,
    engines,
    voiceNotice,
    sttSupported: useWhisper || browserStt,
    voiceName: engines.tts === "natural" ? `${engines.ttsProvider} natural voice (${gender})` : (browserVoice?.name ?? null),
    /** Learned loudness of the caller's voice (null until they have spoken), for barge-in detection. */
    clientLevel: () => gateRef.current.clientLevel,
  };
}
