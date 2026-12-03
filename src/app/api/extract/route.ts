import { extractDocument, isSupportedDocument } from "@/lib/extract";
import { errorResponse } from "@/lib/validate";

const MAX_BYTES = 15 * 1024 * 1024;

/** Reads an uploaded document (PDF, Word, text) and returns its text for the chat. Nothing is stored. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file was uploaded" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "That file is larger than 15 MB." }, { status: 413 });
  if (!isSupportedDocument(file.name, file.type)) {
    return Response.json(
      { error: "This file type can't be read yet. Supported: PDF, Word (.docx), and text files like TXT, CSV or MD." },
      { status: 415 },
    );
  }
  try {
    return Response.json(await extractDocument(file));
  } catch (err) {
    return errorResponse(err, 422);
  }
}
