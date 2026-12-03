import { getScenario, keytermsFor } from "@/lib/scenarios";
import { transcribe } from "@/lib/speech";
import { errorResponse } from "@/lib/validate";

// Whisper often "hears" these on near-silent clips; treat them as silence.
const HALLUCINATIONS = /^(thank you\.?|thanks\.?|thanks for watching!?|you|bye\.?|\.+|[\s.]*)$/i;

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "Missing audio" }, { status: 400 });
  if (audio.size > 10 * 1024 * 1024) return Response.json({ error: "Audio too long" }, { status: 413 });
  const language = typeof form?.get("language") === "string" ? String(form.get("language")) : undefined;

  try {
    // Vocabulary of the business the caller is talking to (doctor names, areas, products…).
    const scenario = getScenario(String(form?.get("scenarioId") ?? ""));
    const prompt = scenario ? `${scenario.business}. ${keytermsFor(scenario).join(", ")}. Phone numbers have 10 digits.` : undefined;
    const text = await transcribe(audio, language, prompt);
    return Response.json({ text: HALLUCINATIONS.test(text) ? "" : text });
  } catch (err) {
    return errorResponse(err, 502);
  }
}
