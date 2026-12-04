"use client";

// Live microphone -> AssemblyAI real-time speech-to-text (Universal-Streaming v3 WebSocket).
// The mic is captured with an AudioWorklet, converted to 16 kHz 16-bit PCM and sent in ~50 ms chunks.
// AssemblyAI returns partial transcripts while you talk and a final one when it detects the end of your turn.
//
// Only the client's voice should count, so noise is handled in layers:
//  1. Browser: echo cancellation + noise suppression (+ voice isolation where supported), auto-gain off.
//  2. Filters: high-pass (cuts door thumps, table knocks, AC hum) and low-pass (cuts hiss) before sending.
//  3. AssemblyAI's own speech detection: in the bench, music, table taps and a door slam gave no words at all.
//  4. Turn gate (turnGate.ts): ignores turns much quieter than the client (TV, people across the room),
//     filler sounds and low-confidence words.
// AssemblyAI's "voice focus" is NOT used: after one loud moment it silently dropped the caller's softer replies.

import { useCallback, useEffect, useRef, useState } from "react";
import { type GateDecision, type GateWord, TurnGate, turnLevel } from "./turnGate";

const WS_URL = "wss://streaming.assemblyai.com/v3/ws";
const TARGET_RATE = 16000;
const CHUNK_SAMPLES = 800; // 50 ms at 16 kHz

// Runs in the audio thread: forwards raw mic samples to the page.
const WORKLET = `class MicForwarder extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor("mic-forwarder", MicForwarder);`;

/** Languages AssemblyAI streams well. Others (e.g. Telugu) need a different speech-to-text engine. */
export function assemblySupports(lang: string) {
  return /^(en|hi)/i.test(lang);
}

function wsParams(lang: string, keyterms?: string[]) {
  const p = new URLSearchParams({ sample_rate: String(TARGET_RATE), encoding: "pcm_s16le" });
  // The business's own names, places and terms (doctor names, areas, products) so they are spelled right.
  if (keyterms?.length) p.set("keyterms_prompt", JSON.stringify(keyterms.slice(0, 100)));
  if (lang.startsWith("hi")) {
    // Hindi: the default multilingual model, biased towards Hindi.
    p.set("speech_model", "universal-3-6-pro");
    p.set("language_codes", "hi");
  } else {
    p.set("speech_model", "assemblyai-stt-3-7-realtime-agent"); // AssemblyAI's model built for voice agents
  }
  return p;
}

export type AssemblyCallbacks = {
  /** Live words while someone talks. `bargeIn` is true when they are loud and clear enough to interrupt the agent. */
  onPartial?: (text: string, bargeIn: boolean) => void;
  /** The client finished a turn. `endedAt` is when AssemblyAI reported it (performance.now()). */
  onFinal: (text: string, endedAt: number) => void;
  /** A turn that was ignored (background voice, filler sound, low confidence). */
  onIgnored?: (text: string, decision: GateDecision) => void;
  /** Is this finished turn the agent's own voice picked up by the mic? Such turns are dropped before the gate. */
  isEcho?: (text: string) => boolean;
};

type TurnMsg = { type?: string; transcript?: string; end_of_turn?: boolean; turn_order?: number; words?: GateWord[]; error?: string };

export function useAssemblyStream(cb: AssemblyCallbacks) {
  const [status, setStatus] = useState<"off" | "connecting" | "live" | "error">("off");
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const cbRef = useRef(cb);
  useEffect(() => {
    cbRef.current = cb;
  });

  const wsRef = useRef<WebSocket | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const mutedRef = useRef(false);
  const lastTurnRef = useRef(-1);
  const gateRef = useRef(new TurnGate());
  const levelsRef = useRef<number[]>([]); // loudness of each 50 ms chunk since the last finished turn

  const stop = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "Terminate" }));
        ws.close();
      } catch {}
    }
    micRef.current?.getTracks().forEach((t) => t.stop());
    micRef.current = null;
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
    setLevel(0);
    setStatus("off");
  }, []);

  /** While muted (the agent is talking) silence is sent instead of the mic, so the agent doesn't hear itself. */
  const setMuted = useCallback((m: boolean) => {
    mutedRef.current = m;
  }, []);

  /** Opens the mic and the AssemblyAI stream. Resolves true when listening, false on failure (see `error`). */
  const start = useCallback(
    async (lang: string, keyterms?: string[]): Promise<boolean> => {
      stop();
      setError(null);
      setStatus("connecting");
      lastTurnRef.current = -1;
      gateRef.current.reset();
      levelsRef.current = [];
      try {
        const tokenRes = await fetch("/api/assemblyai-token", { method: "POST" });
        const tokenData = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenData.token) throw new Error(tokenData.error || `Couldn't start AssemblyAI (${tokenRes.status})`);

        // Auto-gain off: it would boost a quiet TV or far voice up to the client's level whenever they pause.
        // voiceIsolation is a newer constraint (Chrome, Safari); browsers that don't know it ignore it.
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1, voiceIsolation: true } as MediaTrackConstraints,
        });
        micRef.current = mic;
        const ctx = new AudioContext();
        ctxRef.current = ctx;
        if (ctx.state === "suspended") await ctx.resume().catch(() => {});
        const moduleUrl = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
        await ctx.audioWorklet.addModule(moduleUrl);
        URL.revokeObjectURL(moduleUrl);

        const params = wsParams(lang, keyterms);
        params.set("token", tokenData.token);
        const ws = new WebSocket(`${WS_URL}?${params}`);
        ws.binaryType = "arraybuffer";
        wsRef.current = ws;

        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("AssemblyAI didn't answer in time.")), 10_000);
          ws.onopen = () => {
            clearTimeout(timer);
            resolve();
          };
          ws.onerror = () => {
            clearTimeout(timer);
            reject(new Error("Couldn't connect to AssemblyAI."));
          };
        });

        ws.onmessage = (ev) => {
          let msg: TurnMsg;
          try {
            msg = JSON.parse(String(ev.data));
          } catch {
            return;
          }
          if (msg.type === "Begin") setStatus("live");
          else if (msg.type === "Turn") {
            const text = (msg.transcript ?? "").trim();
            if (msg.end_of_turn) {
              const order = msg.turn_order ?? lastTurnRef.current + 1;
              if (order <= lastTurnRef.current || !text) return; // one final per turn
              lastTurnRef.current = order;
              const level = turnLevel(levelsRef.current);
              levelsRef.current = [];
              cbRef.current.onPartial?.("", false);
              // The agent's own voice through the speakers: drop it before the gate learns its loudness.
              if (cbRef.current.isEcho?.(text)) return;
              const decision = gateRef.current.check(text, msg.words, level);
              if (decision.accept) cbRef.current.onFinal(text, performance.now());
              else cbRef.current.onIgnored?.(text, decision);
            } else if (text) {
              const recent = turnLevel(levelsRef.current.slice(-20)); // about the last second
              cbRef.current.onPartial?.(text, gateRef.current.allowsBargeIn(text, recent));
            }
          } else if (msg.error) {
            setError(`AssemblyAI: ${msg.error}`);
          }
        };
        ws.onclose = (ev) => {
          if (wsRef.current === ws) {
            if (ev.code !== 1000 && ev.code !== 1005) setError(`AssemblyAI closed the stream (${ev.code}${ev.reason ? `: ${ev.reason}` : ""}).`);
            stop();
          }
        };

        // Mic -> speech-band filters -> 16 kHz PCM16 chunks -> WebSocket
        const source = ctx.createMediaStreamSource(mic);
        const highpass = new BiquadFilterNode(ctx, { type: "highpass", frequency: 90, Q: 0.7 }); // door thumps, knocks, hum
        const lowpass = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 7600, Q: 0.7 }); // hiss above speech
        const node = new AudioWorkletNode(ctx, "mic-forwarder");
        const ratio = ctx.sampleRate / TARGET_RATE;
        let pending: number[] = [];
        let pos = 0; // read position in the incoming samples, carried between buffers
        node.port.onmessage = (e: MessageEvent<Float32Array>) => {
          const input = e.data;
          let peak = 0;
          for (let i = 0; i < input.length; i++) peak = Math.max(peak, Math.abs(input[i]));
          setLevel(mutedRef.current ? 0 : Math.min(1, peak * 3));
          // Downsample to 16 kHz by averaging each window of samples (good enough for speech).
          for (; pos < input.length; pos += ratio) {
            const start = Math.floor(pos);
            const end = Math.min(input.length, Math.max(start + 1, Math.floor(pos + ratio)));
            let sum = 0;
            for (let j = start; j < end; j++) sum += input[j];
            pending.push(mutedRef.current ? 0 : sum / (end - start));
          }
          pos -= input.length;
          while (pending.length >= CHUNK_SAMPLES) {
            const chunk = pending.slice(0, CHUNK_SAMPLES);
            pending = pending.slice(CHUNK_SAMPLES);
            const pcm = new Int16Array(CHUNK_SAMPLES);
            let energy = 0;
            for (let k = 0; k < CHUNK_SAMPLES; k++) {
              const s = Math.max(-1, Math.min(1, chunk[k]));
              energy += s * s;
              pcm[k] = s < 0 ? s * 0x8000 : s * 0x7fff;
            }
            // Loudness per chunk, for the turn gate (not while muted: that audio is silence).
            if (!mutedRef.current) {
              levelsRef.current.push(Math.sqrt(energy / CHUNK_SAMPLES));
              if (levelsRef.current.length > 1200) levelsRef.current.splice(0, 200); // keep about the last minute
            }
            if (ws.readyState === WebSocket.OPEN) ws.send(pcm.buffer);
          }
        };
        source.connect(highpass).connect(lowpass).connect(node);
        // Keep the node running without playing the mic back.
        const sink = ctx.createGain();
        sink.gain.value = 0;
        node.connect(sink).connect(ctx.destination);
        setStatus("live");
        return true;
      } catch (err) {
        const e = err as Error & { name?: string };
        setError(
          e.name === "NotAllowedError"
            ? "Microphone access was blocked. Allow the microphone for this site and try again."
            : e.message || "Couldn't start listening.",
        );
        stop();
        setStatus("error");
        return false;
      }
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { start, stop, setMuted, status, error, level, clearError: () => setError(null) };
}
