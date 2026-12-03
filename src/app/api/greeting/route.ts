import { localizedGreeting } from "@/lib/greeting";
import { getScenario } from "@/lib/scenarios";
import { errorResponse } from "@/lib/validate";

/** The agent's opening line in the chosen language: { scenarioId, language, customer? } -> { greeting }. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const scenario = getScenario(String(body?.scenarioId ?? ""));
  if (!scenario) return Response.json({ error: "Unknown scenario" }, { status: 400 });
  try {
    const greeting = await localizedGreeting(
      scenario,
      typeof body?.language === "string" ? body.language : undefined,
      typeof body?.customer === "string" ? body.customer.slice(0, 60) : undefined,
    );
    return Response.json({ greeting });
  } catch (err) {
    return errorResponse(err, 502);
  }
}
