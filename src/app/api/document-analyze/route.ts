import { analyzeDocument, describeDocError } from "@/lib/docAi";

const str = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : undefined);

/**
 * Analyses a document: the whole PDF (base64), its extracted text, or a photo/scan (data URL).
 * Nothing is stored.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const image = str(body?.imageDataUrl, 8_000_000);
  if (image && !/^data:image\/(png|jpe?g|webp);base64,/.test(image)) {
    return Response.json({ error: "Photos must be JPG, PNG or WebP." }, { status: 400 });
  }
  const pdfBase64 = str(body?.pdfBase64, 22_000_000); // 15 MB file as base64
  if (pdfBase64 && !/^[A-Za-z0-9+/=\s]+$/.test(pdfBase64.slice(0, 200))) {
    return Response.json({ error: "The PDF could not be read." }, { status: 400 });
  }
  try {
    return Response.json(
      await analyzeDocument({
        name: str(body?.name, 200) || "document",
        text: str(body?.text, 600_000),
        pages: typeof body?.pages === "number" ? body.pages : undefined,
        pdfBase64: pdfBase64?.replace(/\s/g, ""),
        imageDataUrl: image,
        hint: str(body?.hint, 60),
        language: str(body?.language, 40),
      }),
    );
  } catch (err) {
    const message = describeDocError(err);
    console.error("[document-analyze]", message);
    return Response.json({ error: message }, { status: 502 });
  }
}
