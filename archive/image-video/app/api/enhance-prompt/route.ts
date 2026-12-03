import { getLlmConfig, llmChat } from "@/lib/llm";
import { NoAiError } from "@/lib/agent";
import { errorResponse } from "@/lib/validate";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const prompt = String(body?.prompt ?? "").trim().slice(0, 600);
  const style = String(body?.style ?? "").trim().slice(0, 200);
  if (!prompt) return Response.json({ error: "Missing prompt" }, { status: 400 });

  if (!getLlmConfig()) return errorResponse(new NoAiError(), 503);

  try {
    const improved = await llmChat(
      [
        {
          role: "system",
          content:
            "You rewrite short image ideas into one rich prompt for a text-to-image model. Describe subject, setting, composition, lighting, colours and mood in under 70 words. Keep the user's intent and any brand or product names. Output only the prompt, no quotes or preamble.",
        },
        { role: "user", content: `Idea: ${prompt}${style ? `\nVisual style: ${style}` : ""}` },
      ],
      { temperature: 0.8, maxTokens: 1024 },
    );
    return Response.json({ prompt: improved.replace(/^["']|["']$/g, ""), mode: "live" });
  } catch (err) {
    return errorResponse(err, 502);
  }
}
