import { getScenario, keytermsFor } from "@/lib/scenarios";
import { inNativeScript, nativePrompt, scriptFor, toNativeScript } from "@/lib/nativeScript";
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
    const vocabulary = scenario ? `${scenario.business}. ${keytermsFor(scenario).join(", ")}.` : undefined;

    // Telugu / Hindi: the full Whisper model (the turbo one tends to answer in English), a hint written in the
    // language's own script, and a script check so the transcript stays in Telugu (or Hindi).
    if (scriptFor(language)) {
      const model = process.env.GROQ_STT_MODEL_REGIONAL?.trim() || "whisper-large-v3";
      let text = await transcribe(audio, language, nativePrompt(language, vocabulary), model);
      if (text && !inNativeScript(text, language)) {
        // Try once more with only the native-script hint, then rewrite in the right script if still needed.
        const retry = await transcribe(audio, language, nativePrompt(language), model).catch(() => "");
        text = inNativeScript(retry, language) && retry ? retry : await toNativeScript(retry || text, language);
      }
      return Response.json({ text: HALLUCINATIONS.test(text) ? "" : text });
    }

    const text = await transcribe(audio, language, vocabulary ? `${vocabulary} Phone numbers have 10 digits.` : undefined);
    return Response.json({ text: HALLUCINATIONS.test(text) ? "" : text });
  } catch (err) {
    return errorResponse(err, 502);
  }
}
