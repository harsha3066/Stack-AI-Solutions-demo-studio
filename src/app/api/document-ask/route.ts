import { askDocument, describeDocError } from "@/lib/docAi";
import { cleanMessages } from "@/lib/validate";

/** Answers a question about a document using its full text. Nothing is stored. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.slice(0, 600_000) : "";
  const question = typeof body?.question === "string" ? body.question.trim().slice(0, 1000) : "";
  if (!text || !question) return Response.json({ error: "Send the document text and a question" }, { status: 400 });
  try {
    const answer = await askDocument({
      name: typeof body?.name === "string" ? body.name.slice(0, 200) : "document",
      text,
      question,
      history: cleanMessages(body?.history),
      language: typeof body?.language === "string" ? body.language.slice(0, 40) : undefined,
    });
    return Response.json({ answer });
  } catch (err) {
    const message = describeDocError(err);
    console.error("[document-ask]", message);
    return Response.json({ error: message }, { status: 502 });
  }
}
