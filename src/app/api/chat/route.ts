import { agentTurn } from "@/lib/agent";
import { getScenario } from "@/lib/scenarios";
import { cleanAttachments } from "@/lib/attachments";
import { cleanMessages, errorResponse } from "@/lib/validate";
import { INDUSTRIES } from "@/lib/waFlows";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const scenario = getScenario(String(body?.scenarioId ?? ""));
  if (!scenario) return Response.json({ error: "Unknown scenario" }, { status: 400 });

  try {
    const result = await agentTurn({
      scenario,
      // Keep attachments (photos, documents) that came with each message.
      messages: cleanMessages(body?.messages).map((m, i) => ({
        ...m,
        attachments: cleanAttachments(Array.isArray(body?.messages) ? body.messages.slice(-40)[i]?.attachments : undefined),
      })),
      language: typeof body?.language === "string" ? body.language : undefined,
      customer: typeof body?.customer === "string" ? body.customer.slice(0, 60) : undefined,
      focus: INDUSTRIES.find((i) => i.id === body?.focus),
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err, 502);
  }
}
