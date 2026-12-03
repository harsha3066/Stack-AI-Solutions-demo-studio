// Browser helper: fetch a generated image from our /api/image proxy as a blob URL,
// retrying automatically when the free tier asks us to wait.

export type Aspect = "square" | "landscape" | "portrait";

export class RateLimitError extends Error {
  constructor(
    message: string,
    public retryAfter: number,
  ) {
    super(message);
  }
}

export async function fetchImage(prompt: string, aspect: Aspect, seed: number, signal?: AbortSignal): Promise<string> {
  const qs = new URLSearchParams({ prompt, aspect, seed: String(seed) });
  const res = await fetch(`/api/image?${qs}`, { signal });
  if (res.ok) return URL.createObjectURL(await res.blob());
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) throw new RateLimitError(data.error ?? "Rate limited", Number(data.retryAfter) || 45);
  // The free service sometimes has brief outages; treat them as a short wait.
  if ([502, 503, 504].includes(res.status)) throw new RateLimitError(data.error ?? "Image service busy", 8);
  throw new Error(data.error ?? `Image request failed (${res.status})`);
}

/** Like fetchImage, but waits and retries on rate limits. `onWait` reports the seconds remaining. */
export async function fetchImagePatiently(
  prompt: string,
  aspect: Aspect,
  seed: number,
  onWait?: (secondsLeft: number) => void,
  signal?: AbortSignal,
  maxAttempts = 4,
): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetchImage(prompt, aspect, seed, signal);
    } catch (err) {
      if (!(err instanceof RateLimitError) || attempt >= maxAttempts) throw err;
      for (let s = err.retryAfter; s > 0; s--) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        onWait?.(s);
        await new Promise((r) => setTimeout(r, 1000));
      }
      onWait?.(0);
    }
  }
}
