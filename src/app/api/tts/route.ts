import { type VoiceGender, synthesize } from "@/lib/speech";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const text = String(body?.text ?? "").trim().slice(0, 2000);
  const gender: VoiceGender = body?.gender === "male" ? "male" : "female";
  const lang = typeof body?.lang === "string" ? body.lang.slice(0, 10) : "en-IN";
  if (!text) return Response.json({ error: "Missing text" }, { status: 400 });

  const result = await synthesize(text, gender, lang);
  if (!result.ok) {
    console.error("[tts]", result.code, result.message);
    return Response.json({ error: result.message, code: result.code }, { status: result.status });
  }
  return new Response(result.audio, { headers: { "Content-Type": result.contentType, "Cache-Control": "private, max-age=3600" } });
}
