// Server-only: turns a document's extracted text into a clean, readable layout for the Extractor tab.
// PDF text comes out flat (columns merged into one line, rows wrapped across lines). Claude rebuilds the structure
// (headings, label/value fields, tables, lists, paragraphs) while keeping every word and number exactly as written.
//
// Long documents are split into page groups that are laid out in parallel, so even a long file finishes quickly.
// Needs ANTHROPIC_API_KEY; without it the browser shows its own simpler layout.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { DOC_MODEL } from "./docAi";

const Block = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), text: z.string() }),
  z.object({ type: z.literal("paragraph"), text: z.string() }),
  z.object({ type: z.literal("fields"), title: z.string(), items: z.array(z.object({ label: z.string(), value: z.string() })) }),
  z.object({ type: z.literal("table"), title: z.string(), columns: z.array(z.string()), rows: z.array(z.array(z.string())) }),
  z.object({ type: z.literal("list"), ordered: z.boolean(), items: z.array(z.string()) }),
  z.object({ type: z.literal("note"), text: z.string() }),
]);

const Layout = z.object({
  pages: z.array(z.object({ page: z.number().int(), blocks: z.array(Block) })),
});

export type LayoutBlock = z.infer<typeof Block>;
export type LayoutPage = { page: number; blocks: LayoutBlock[] };
export type DocLayout = {
  pages: LayoutPage[];
  /** True when the text has [Page N] markers (PDFs); false for Word and text files. */
  paged: boolean;
  /** Pages (or parts) that were too long to lay out; the browser shows them as plain text. */
  skipped: number[];
};

const SYSTEM = `You format the raw text extracted from a document so a person can read it easily, like a clean digital copy of the original.
The text came out of a PDF or Word file: table columns are often merged into one line, table rows and sentences are often wrapped across several lines, and headers or footers repeat.
Rebuild the structure using these blocks, in the original reading order:
- heading: a title or section heading.
- paragraph: running text. Join lines that belong to the same sentence or paragraph.
- fields: label/value pairs such as "Account No. 7947825154" or "Invoice date: 3 Mar 2026" (label "Account No.", value "7947825154"). Group consecutive pairs into one block; title is the group's heading or "".
- table: anything with rows and columns (transactions, line items, test results, schedules). Use the table's own column headers. Rebuild each row: merge a row that was wrapped across lines, and split merged values into the right columns (for statements, the change in balance tells you whether an amount is a withdrawal or a deposit). Leave a cell "" when it is empty. title is the table's heading or "".
- list: bulleted or numbered items (ordered true for numbered lists, without the numbers in the items).
- note: fine print, footers, page footers, disclaimers.
Rules: keep EVERY word, number, date, code and amount exactly as written, never summarize, shorten, translate, correct or invent anything, and never drop content. Only fix line breaks and arrange the text into blocks. Ignore stray single characters that are clearly extraction noise. Return one entry in pages for each page in the input, numbered as in the input.`;

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

const CHUNK_CHARS = 6_000; // about 2-3 dense pages: small enough to finish fast, run in parallel
const MAX_CHARS = 160_000; // pages after this are shown as plain text
const PARALLEL = 6;

type Part = { page: number; text: string };

/** Splits "[Page N]" text into pages; text without markers into numbered parts of about CHUNK_CHARS. */
function splitPages(text: string): { parts: Part[]; paged: boolean } {
  const marked = [...text.matchAll(/\[Page (\d+)\]\n?([\s\S]*?)(?=\n*\[Page \d+\]|$)/g)];
  if (marked.length) return { parts: marked.map((m) => ({ page: Number(m[1]), text: m[2].trim() })), paged: true };
  const parts: Part[] = [];
  let current = "";
  for (const para of text.split(/\n{2,}/)) {
    if (current && current.length + para.length > CHUNK_CHARS) {
      parts.push({ page: parts.length + 1, text: current.trim() });
      current = "";
    }
    current += `${para}\n\n`;
  }
  if (current.trim()) parts.push({ page: parts.length + 1, text: current.trim() });
  return { parts, paged: false };
}

/** Groups pages into chunks of up to CHUNK_CHARS (a single longer page is its own chunk). */
function chunk(parts: Part[]): Part[][] {
  const chunks: Part[][] = [];
  let current: Part[] = [];
  let size = 0;
  for (const p of parts) {
    if (current.length && size + p.text.length > CHUNK_CHARS) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(p);
    size += p.text.length;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

async function layoutChunk(name: string, parts: Part[], paged: boolean): Promise<LayoutPage[]> {
  const label = paged ? "Page" : "Part";
  const body = parts.map((p) => `[${label} ${p.page}]\n${p.text}`).join("\n\n");
  const response = await anthropic().messages.parse({
    model: DOC_MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: "user", content: `Document: ${name}\n\n${body}` }],
    output_config: { effort: "low", format: zodOutputFormat(Layout) },
  });
  if (response.stop_reason === "refusal") throw new Error("This part couldn't be formatted.");
  if (response.stop_reason === "max_tokens") throw new Error("This part was too long to format.");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("The layout came back incomplete.");
  const wanted = new Set(parts.map((p) => p.page));
  return parsed.pages.filter((p) => wanted.has(p.page));
}

/** Runs tasks with at most `limit` in flight. */
async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<PromiseSettledResult<T>[]> {
  const results: PromiseSettledResult<T>[] = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]().then(
        (value) => ({ status: "fulfilled", value }) as const,
        (reason) => ({ status: "rejected", reason }) as const,
      );
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

export async function layoutDocument(input: { name: string; text: string }): Promise<DocLayout> {
  const { parts, paged } = splitPages(input.text);
  let budget = MAX_CHARS;
  const included = parts.filter((p) => (budget -= p.text.length) >= 0 || p === parts[0]);
  const chunks = chunk(included);
  const results = await pool(
    chunks.map((c) => () => layoutChunk(input.name, c, paged)),
    PARALLEL,
  );
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === results.length) throw (failed[0] as PromiseRejectedResult).reason;

  const done = new Map<number, LayoutPage>();
  for (const r of results) if (r.status === "fulfilled") for (const p of r.value) done.set(p.page, p);
  const pages = [...done.values()].sort((a, b) => a.page - b.page);
  return { pages, paged, skipped: parts.map((p) => p.page).filter((n) => !done.has(n)) };
}
