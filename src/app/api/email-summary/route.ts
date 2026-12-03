import { cleanEmail, summarizeEmail, summarizeInbox } from "@/lib/emailAi";
import { errorResponse } from "@/lib/validate";

const str = (x: unknown, max = 40) => (typeof x === "string" ? x.slice(0, max) : undefined);

/** { email, language?, tone? } -> one email's summary; { emails: [...], language? } -> inbox digest. Nothing is stored. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const language = str(body?.language);
  try {
    if (Array.isArray(body?.emails)) {
      const emails = body.emails.map(cleanEmail).filter(Boolean);
      if (!emails.length) return Response.json({ error: "No emails to summarize" }, { status: 400 });
      return Response.json(await summarizeInbox(emails, { language }));
    }
    const email = cleanEmail(body?.email);
    if (!email) return Response.json({ error: "The email is empty" }, { status: 400 });
    return Response.json(await summarizeEmail(email, { language, tone: str(body?.tone), length: str(body?.length), me: str(body?.me, 80) }));
  } catch (err) {
    return errorResponse(err, 502);
  }
}
