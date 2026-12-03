import { ASPECTS, generateImage } from "@/lib/image";

// Proxies image generation so API keys stay on the server and images are same-origin
// (the video demo draws them on a canvas and records it, which needs untainted images).
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const prompt = (searchParams.get("prompt") ?? "").trim().slice(0, 1200);
  if (!prompt) return Response.json({ error: "Missing prompt" }, { status: 400 });

  const aspect = ASPECTS[(searchParams.get("aspect") ?? "square") as keyof typeof ASPECTS] ?? ASPECTS.square;
  const seed = Number.parseInt(searchParams.get("seed") ?? "", 10);

  const result = await generateImage({
    prompt,
    ...aspect,
    seed: Number.isFinite(seed) ? seed : Math.floor(Math.random() * 1_000_000),
  });

  if (!result.ok) {
    return Response.json(
      { error: result.message, retryAfter: result.retryAfter },
      { status: result.status, headers: result.retryAfter ? { "Retry-After": String(result.retryAfter) } : undefined },
    );
  }
  return new Response(result.bytes, {
    headers: { "Content-Type": result.contentType, "Cache-Control": "private, max-age=86400" },
  });
}
