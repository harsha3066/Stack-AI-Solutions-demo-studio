// Server-only image generation via Pollinations.
// - No key: free "classic" endpoint, rate-limited per IP (about one image every 45 s), small logo in corner.
// - POLLINATIONS_API_KEY set (free credits at enter.pollinations.ai): no per-IP limit, no logo, more models.

export type ImageRequest = { prompt: string; width: number; height: number; seed: number };

export type ImageResult =
  | { ok: true; bytes: ArrayBuffer; contentType: string }
  | { ok: false; status: number; message: string; retryAfter?: number };

export function imageProviderName() {
  return process.env.POLLINATIONS_API_KEY?.trim() ? "Pollinations (API key)" : "Pollinations (free, rate-limited)";
}

export async function generateImage(req: ImageRequest): Promise<ImageResult> {
  const key = process.env.POLLINATIONS_API_KEY?.trim();
  const prompt = encodeURIComponent(req.prompt);
  const params = new URLSearchParams({
    width: String(req.width),
    height: String(req.height),
    seed: String(req.seed),
    nologo: "true",
  });

  let url: string;
  const headers: Record<string, string> = {};
  if (key) {
    params.set("model", process.env.POLLINATIONS_IMAGE_MODEL?.trim() || "flux");
    url = `https://gen.pollinations.ai/image/${prompt}?${params}`;
    headers.Authorization = `Bearer ${key}`;
  } else {
    url = `https://image.pollinations.ai/prompt/${prompt}?${params}`;
  }

  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
  } catch (err) {
    return { ok: false, status: 504, message: `Image service did not respond: ${(err as Error).message}` };
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (res.ok && contentType.startsWith("image/")) {
    return { ok: true, bytes: await res.arrayBuffer(), contentType };
  }

  const retryAfter = Number(res.headers.get("retry-after")) || undefined;
  if (res.status === 402 || res.status === 429) {
    return {
      ok: false,
      status: 429,
      retryAfter: retryAfter ?? 45,
      message:
        "The free image service allows one image about every 45 seconds. Wait a moment and try again, or add a POLLINATIONS_API_KEY to remove the limit.",
    };
  }
  const body = await res.text().catch(() => "");
  return {
    ok: false,
    status: res.ok ? 502 : res.status,
    message: `Image service returned ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`,
  };
}

/** Sizes that fit the free tier's 768x768-pixel area limit. */
export const ASPECTS = {
  square: { width: 768, height: 768 },
  landscape: { width: 1024, height: 576 },
  portrait: { width: 576, height: 1024 },
} as const;
