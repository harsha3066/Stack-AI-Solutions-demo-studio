import { cleanEmail } from "@/lib/emailAi";
import { composeEmail, suggestReplies } from "@/lib/emailCompose";
import { errorResponse } from "@/lib/validate";

const str = (x: unknown, max = 40) => (typeof x === "string" ? x.slice(0, max) : undefined);

/**
 * { mode: "suggest", email, tone?, length?, language?, me? } -> { suggestions: [{ label, reply }] }
 * { mode: "compose", context, tone?, length?, language?, to?, me?, replyTo? } -> { subject, body }
 * Nothing is stored or sent.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const common = { tone: str(body?.tone), length: str(body?.length), language: str(body?.language), me: str(body?.me, 80) };
  try {
    if (body?.mode === "suggest") {
      const email = cleanEmail(body?.email);
      if (!email) return Response.json({ error: "The email is empty" }, { status: 400 });
      return Response.json({ suggestions: await suggestReplies(email, common) });
    }
    if (body?.mode === "compose") {
      const context = str(body?.context, 6000)?.trim();
      if (!context) return Response.json({ error: "Write a few notes about what the email should say." }, { status: 400 });
      const replyTo = body?.replyTo ? cleanEmail(body.replyTo) ?? undefined : undefined;
      return Response.json(await composeEmail({ ...common, context, to: str(body?.to, 200), replyTo }));
    }
    return Response.json({ error: "Unknown mode" }, { status: 400 });
  } catch (err) {
    return errorResponse(err, 502);
  }
}
