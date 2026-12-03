// Attachments in chat messages (images and documents) and a small retrieval step for documents:
// long documents are split into chunks and only the chunks most relevant to the latest question are
// given to the AI (with page numbers), which keeps answers grounded and requests within rate limits.

export type ImageAttachment = { kind: "image"; name: string; dataUrl: string };
export type DocumentAttachment = { kind: "document"; name: string; text: string; pages?: number };
export type Attachment = ImageAttachment | DocumentAttachment;

const STOP = new Set(
  "the a an and or of to in on for with is are was were be been it this that these those what which who whom how why when where can could would should do does did i you we they he she my your our their me us them from by as at about into than then there here please tell give show explain document pdf file page pages any all some more most other such only also just".split(
    " ",
  ),
);

function words(text: string) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !STOP.has(w));
}

type Chunk = { doc: string; page?: number; index: number; text: string };

/** Splits a document into ~1,200-character chunks, keeping track of "[Page N]" markers. */
function chunkDocument(doc: DocumentAttachment, size = 1200, overlap = 200): Chunk[] {
  const chunks: Chunk[] = [];
  const parts = doc.text.split(/\[Page (\d+)\]/);
  // parts: [before, "1", page1Text, "2", page2Text, ...] or just [text] for non-PDFs
  const sections: { page?: number; text: string }[] = [];
  if (parts.length > 1) {
    for (let i = 1; i < parts.length; i += 2) sections.push({ page: Number(parts[i]), text: parts[i + 1] ?? "" });
  } else {
    sections.push({ text: doc.text });
  }
  for (const s of sections) {
    const t = s.text.trim();
    for (let start = 0; start < t.length; start += size - overlap) {
      chunks.push({ doc: doc.name, page: s.page, index: chunks.length, text: t.slice(start, start + size) });
      if (start + size >= t.length) break;
    }
  }
  return chunks;
}

/**
 * Picks the parts of the shared documents most relevant to `question`, within `budget` characters.
 * Always includes the start of the newest document so summaries and "what is this?" work.
 */
export function documentExcerpts(docs: DocumentAttachment[], question: string, budget = 7000): string {
  if (!docs.length) return "";
  const all = docs.flatMap((d) => chunkDocument(d));
  const q = [...new Set(words(question))];

  // inverse document frequency over chunks, so rare words count more
  const df = new Map<string, number>();
  const chunkWords = all.map((c) => new Set(words(c.text)));
  for (const set of chunkWords) for (const w of set) df.set(w, (df.get(w) ?? 0) + 1);
  const scored = all.map((c, i) => {
    let score = 0;
    const text = c.text.toLowerCase();
    for (const w of q) {
      if (!chunkWords[i].has(w)) continue;
      const tf = text.split(w).length - 1;
      score += (1 + Math.log(tf)) * Math.log(1 + all.length / (df.get(w) ?? 1));
    }
    return { c, score };
  });

  const picked = new Set<Chunk>();
  let used = 0;
  const take = (c: Chunk) => {
    if (picked.has(c) || used + c.text.length > budget) return;
    picked.add(c);
    used += c.text.length;
  };
  const newest = docs[0].name;
  all.filter((c) => c.doc === newest).slice(0, 2).forEach(take); // the opening of the newest document
  scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .forEach((s) => take(s.c));
  // Generic questions ("summarise this") with nothing matched: fill with the document in order.
  if (used < budget * 0.6) all.forEach(take);

  return [...picked]
    .sort((a, b) => a.index - b.index)
    .map((c) => `--- ${c.doc}${c.page ? `, page ${c.page}` : ""} ---\n${c.text.trim()}`)
    .join("\n\n");
}

/** Short label used in the plain-text history, e.g. "[Attached document: Report.pdf (12 pages)]". */
export function attachmentLabel(a: Attachment) {
  return a.kind === "image" ? `[Attached photo: ${a.name}]` : `[Attached document: ${a.name}${a.pages ? ` (${a.pages} pages)` : ""}]`;
}

/** Validates attachments coming from the browser. */
export function cleanAttachments(value: unknown): Attachment[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: Attachment[] = [];
  for (const a of value.slice(0, 5)) {
    if (!a || typeof a !== "object") continue;
    const name = String((a as { name?: unknown }).name ?? "file").slice(0, 200);
    if ((a as { kind?: unknown }).kind === "image") {
      const dataUrl = String((a as { dataUrl?: unknown }).dataUrl ?? "");
      if (/^data:image\/(png|jpe?g|webp|gif);base64,/.test(dataUrl) && dataUrl.length < 6_000_000) out.push({ kind: "image", name, dataUrl });
    } else if ((a as { kind?: unknown }).kind === "document") {
      const text = String((a as { text?: unknown }).text ?? "").slice(0, 300_000);
      const pages = Number((a as { pages?: unknown }).pages) || undefined;
      if (text.trim()) out.push({ kind: "document", name, text, pages });
    }
  }
  return out.length ? out : undefined;
}
