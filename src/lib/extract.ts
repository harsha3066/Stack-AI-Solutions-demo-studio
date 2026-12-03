// Server-only: turn an uploaded document into plain text the assistant can read.
// PDF (unpdf / pdf.js, page by page), Word .docx (mammoth), and plain-text formats.

import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export type ExtractedDoc = {
  text: string; // pages are marked "[Page N]" so answers can cite them
  pages?: number;
  chars: number;
  truncated: boolean;
  kind: "pdf" | "docx" | "text";
};

const MAX_CHARS = 300_000; // ~100 pages of text; enough for demos
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|log|xml|html?|yaml|yml)$/i;

export function isSupportedDocument(name: string, type: string) {
  return (
    type === "application/pdf" ||
    /\.pdf$/i.test(name) ||
    /\.docx$/i.test(name) ||
    type.startsWith("text/") ||
    TEXT_EXT.test(name)
  );
}

function finish(text: string, kind: ExtractedDoc["kind"], pages?: number): ExtractedDoc {
  const clean = text
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return {
    text: clean.slice(0, MAX_CHARS),
    pages,
    chars: clean.length,
    truncated: clean.length > MAX_CHARS,
    kind,
  };
}

export async function extractDocument(file: File): Promise<ExtractedDoc> {
  const name = file.name || "file";
  const buffer = new Uint8Array(await file.arrayBuffer());

  if (file.type === "application/pdf" || /\.pdf$/i.test(name)) {
    const pdf = await getDocumentProxy(buffer);
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const body = text.map((t, i) => `[Page ${i + 1}]\n${t.trim()}`).join("\n\n");
    const result = finish(body, "pdf", totalPages);
    if (result.text.replace(/\[Page \d+\]/g, "").trim().length < 20) {
      throw new Error(
        "This PDF has no readable text (it is probably a scanned image). Try sending the pages as photos instead.",
      );
    }
    return result;
  }

  if (/\.docx$/i.test(name)) {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
    return finish(value, "docx");
  }

  if (file.type.startsWith("text/") || TEXT_EXT.test(name)) {
    return finish(new TextDecoder("utf-8").decode(buffer), "text");
  }

  throw new Error("This file type can't be read yet. Supported: PDF, Word (.docx), and text files like TXT, CSV or MD.");
}
