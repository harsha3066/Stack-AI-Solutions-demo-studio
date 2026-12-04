import { claudeConfigured, describeDocError } from "@/lib/docAi";
import { layoutDocument } from "@/lib/docLayout";

/** Lays out a document's extracted text (headings, fields, tables, lists) for easy reading. Nothing is stored. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.slice(0, 600_000).trim() : "";
  if (!text) return Response.json({ error: "Send the document text" }, { status: 400 });
  if (!claudeConfigured()) return Response.json({ error: "Formatting needs a Claude key (ANTHROPIC_API_KEY)." }, { status: 501 });
  try {
    return Response.json(await layoutDocument({ name: typeof body?.name === "string" ? body.name.slice(0, 200) : "document", text }));
  } catch (err) {
    const message = describeDocError(err);
    console.error("[document-layout]", message);
    return Response.json({ error: message }, { status: 502 });
  }
}
