import { getLlmConfig, llmChat, parseJsonLoose } from "@/lib/llm";
import { NoAiError } from "@/lib/agent";
import { errorResponse } from "@/lib/validate";

export type Scene = { headline: string; narration: string; imagePrompt: string; emoji: string };
export type Storyboard = { title: string; scenes: Scene[] };

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const topic = String(body?.topic ?? "").trim().slice(0, 400);
  const style = String(body?.style ?? "").trim().slice(0, 200);
  const count = Math.min(6, Math.max(3, Number(body?.scenes) || 4));
  if (!topic) return Response.json({ error: "Missing topic" }, { status: 400 });

  if (!getLlmConfig()) return errorResponse(new NoAiError(), 503);

  try {
    const raw = await llmChat(
      [
        {
          role: "system",
          content: `You are a creative director writing short animated explainer videos for businesses.
Return JSON only: {"title": "max 6 words", "scenes": [{"headline": "max 6 words", "narration": "one spoken sentence, max 22 words", "imagePrompt": "detailed text-to-image prompt for this scene, max 45 words, no text or letters in the image", "emoji": "one emoji"}]}
Write exactly ${count} scenes that flow as a story: hook, problem, solution, benefit, call to action.
Every imagePrompt must end with this visual style: ${style || "clean modern illustration"}.`,
        },
        { role: "user", content: `Video topic: ${topic}` },
      ],
      { json: true, temperature: 0.8, maxTokens: 1500 },
    );
    const board = parseJsonLoose<Storyboard>(raw);
    if (!board?.scenes?.length) throw new Error("The AI did not return a usable storyboard. Try again.");
    board.scenes = board.scenes.slice(0, count).map((s) => ({
      headline: String(s.headline ?? ""),
      narration: String(s.narration ?? ""),
      imagePrompt: String(s.imagePrompt ?? topic),
      emoji: String(s.emoji ?? "✨"),
    }));
    return Response.json({ ...board, mode: "live" });
  } catch (err) {
    return errorResponse(err, 502);
  }
}
