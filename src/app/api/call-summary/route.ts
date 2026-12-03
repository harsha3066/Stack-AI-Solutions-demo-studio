import { summarizeCall } from "@/lib/agent";
import { getScenario } from "@/lib/scenarios";
import { cleanMessages, errorResponse } from "@/lib/validate";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const scenario = getScenario(String(body?.scenarioId ?? ""));
  if (!scenario) return Response.json({ error: "Unknown scenario" }, { status: 400 });

  try {
    return Response.json(await summarizeCall(scenario, cleanMessages(body?.transcript)));
  } catch (err) {
    return errorResponse(err, 502);
  }
}
