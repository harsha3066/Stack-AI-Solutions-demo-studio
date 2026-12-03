import { claudeConfigured, describeClaudeError, streamVoiceReply, VOICE_MODEL } from "@/lib/claudeVoice";
import { getScenario } from "@/lib/scenarios";
import { cleanMessages } from "@/lib/validate";

/**
 * Sandwich voice agent, middle layer: streams Claude's reply as newline-delimited JSON.
 *   {"type":"text","text":"..."}   each piece of the reply as it is written
 *   {"type":"done","model":...,"usage":{...}}  at the end
 *   {"type":"error","message":"..."}           if Claude fails mid-stream
 */
export async function POST(request: Request) {
  if (!claudeConfigured()) {
    return Response.json({ error: "Claude is not connected. Add ANTHROPIC_API_KEY to .env.local and restart the dev server." }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  const scenario = getScenario(String(body?.scenarioId ?? ""));
  if (!scenario) return Response.json({ error: "Unknown scenario" }, { status: 400 });
  const messages = cleanMessages(body?.messages).filter((m) => m.role !== "system") as { role: "user" | "assistant"; content: string }[];
  if (!messages.length || messages.at(-1)?.role !== "user") return Response.json({ error: "Send the conversation ending with the caller's words" }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
      try {
        const { usage, stopReason } = await streamVoiceReply(
          {
            scenario,
            messages,
            language: typeof body?.language === "string" ? body.language : undefined,
            customer: typeof body?.customer === "string" ? body.customer.slice(0, 60) : undefined,
          },
          (text) => send({ type: "text", text }),
          request.signal,
        );
        send({
          type: "done",
          model: VOICE_MODEL,
          stopReason,
          usage: {
            input: usage.input_tokens,
            output: usage.output_tokens,
            cacheRead: usage.cache_read_input_tokens ?? 0,
            cacheWrite: usage.cache_creation_input_tokens ?? 0,
          },
        });
      } catch (err) {
        if (!request.signal.aborted) {
          const { message } = describeClaudeError(err);
          console.error("[voice-llm]", message);
          send({ type: "error", message });
        }
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
