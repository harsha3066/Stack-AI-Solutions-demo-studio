// Server-only: the Document Extractor & Analyzer.
//   analyzeDocument -> what the document is about, what's inside (section by section), the key points to pay
//                      attention to, key fields and tables, arithmetic checks, insights and risks
//   askDocument     -> answers a question about the document, citing pages
//
// Engine: Claude Haiku 5.5 when ANTHROPIC_API_KEY is set. It reads the WHOLE document: PDFs are sent as PDFs
// (text, tables, layout and scanned pages), other files as their full text, photos as images. The answer is
// returned as structured JSON (schema below), so it is always complete and well-formed.
// Fallback: Groq (free tier), which can only read the first part of a long document.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { documentExcerpts } from "./attachments";
import { type ApiMessage, type ChatMessage, llmChat, llmChatParts, parseJsonLoose, visionModel } from "./llm";

export type DocAnalysis = {
  docType: string;
  title: string;
  summary: string;
  /** What the document is about: purpose, who it is for, context. */
  overview: string;
  /** What's inside, section by section. */
  contents: { section: string; pages: string; summary: string }[];
  /** The key aspects a reader must pay attention to. */
  keyPoints: { point: string; why: string; pages: string }[];
  fields: { label: string; value: string }[];
  tables: { title: string; columns: string[]; rows: string[][] }[];
  checks: { label: string; ok: boolean; note: string }[];
  insights: string[];
  risks: { level: "high" | "medium" | "low"; text: string }[];
  /** Text read from a photo or scan, so follow-up questions can use it. */
  readText?: string;
  /** Which engine read the document, and how much of it. */
  engine: string;
  coverage: string;
};

export const DOC_MODEL = process.env.CLAUDE_DOC_MODEL?.trim() || "claude-haiku-5-5";

export function claudeConfigured() {
  return !!process.env.ANTHROPIC_API_KEY?.trim();
}

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic()); // reads ANTHROPIC_API_KEY

// ---------------- instructions ----------------

const TYPE_GUIDE = `What to extract by type (8 to 20 fields):
- Invoice / bill / purchase order: vendor, buyer, number, dates (issue, due), GSTIN/PAN, payment terms, bank details, subtotal, each tax, total, amount in words. Table: line items. Checks: line items add up to subtotal, tax % applied correctly, subtotal + tax = total, due date present.
- Contract / agreement: parties, type, start date, term, rent/fees, deposit, escalation, notice period, lock-in, renewal, termination, penalties, jurisdiction, signatures. Risks: one-sided clauses, missing clauses, unusual penalties. Checks: dates consistent, signatures present.
- Resume / CV: name, current role, total experience, location, skills, education, certifications, notice period. Table: work history (company, role, years). Insights: strengths and gaps. Do not extract phone numbers or email addresses.
- Bank statement: account holder, bank, period, opening and closing balance, total credits, total debits. Table: largest transactions. Checks: opening + credits - debits = closing. Insights: recurring payments, unusual items.
- Medical / lab report: patient name, age, date, lab, tests with value, unit and reference range (as a table), out-of-range results. Never diagnose; say results should be discussed with a doctor.
- Policy, handbook, report, proposal, manual or anything else: the most important facts, dates, amounts, names, rules and obligations.`;

function instructions(hint: string, language: string) {
  return `You are an expert document analyst. Read the ENTIRE document carefully, every page from start to end, before answering. ${
    hint && hint !== "Auto-detect" ? `The user says this is a: ${hint}.` : "First work out what kind of document it is."
  }
Produce:
- docType and a short, specific title.
- summary: 2-3 sentences on what the document is and what matters most.
- overview: one paragraph (4-6 sentences) explaining what the document is about: its purpose, who issued it and for whom, the period or context it covers, and its overall conclusion or effect.
- contents: what the document contains, section by section in order (use its own headings when it has them; group very short sections). For each: the section name, the pages ("3" or "4-6"; "" when pages are not marked) and a one-sentence summary of what it says. Cover the whole document, including the last pages.
- keyPoints: the 5 to 10 most important things a reader must pay attention to (obligations, deadlines, amounts, conditions, exceptions, penalties, unusual or surprising terms, numbers that don't add up). For each: the point, why it matters, and the pages.
- fields: key facts as label/value pairs, values copied exactly as written.
- tables: important tables (line items, transactions, test results, schedules), up to 40 rows each.
- checks: arithmetic and consistency checks you can do (show the numbers in "note").
- insights: up to 6 useful observations. risks: risks, red flags or missing items, each high, medium or low.
${TYPE_GUIDE}
Rules: use only what is in the document and never invent anything; leave a field out if it is not in the document (never write "N/A"); keep field values in the document's language; write everything else in ${language}. Use empty lists when there is nothing to report.`;
}

// ---------------- Claude (whole document) ----------------

const Analysis = z.object({
  docType: z.string(),
  title: z.string(),
  summary: z.string(),
  overview: z.string(),
  contents: z.array(z.object({ section: z.string(), pages: z.string(), summary: z.string() })),
  keyPoints: z.array(z.object({ point: z.string(), why: z.string(), pages: z.string() })),
  fields: z.array(z.object({ label: z.string(), value: z.string() })),
  tables: z.array(z.object({ title: z.string(), columns: z.array(z.string()), rows: z.array(z.array(z.string())) })),
  checks: z.array(z.object({ label: z.string(), ok: z.boolean(), note: z.string() })),
  insights: z.array(z.string()),
  risks: z.array(z.object({ level: z.enum(["high", "medium", "low"]), text: z.string() })),
  readText: z.string(),
});

const MAX_TEXT_CHARS = 600_000; // ~150k tokens: far beyond any document a person uploads here

async function analyzeWithClaude(input: AnalyzeInput, language: string, hint: string): Promise<DocAnalysis> {
  const content: Anthropic.ContentBlockParam[] = [];
  let coverage = "";
  const needsReadText = !input.text; // photos and scanned PDFs: also return the text, for questions later
  if (input.pdfBase64) {
    content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: input.pdfBase64 }, title: input.name });
    coverage = input.pages ? `all ${input.pages} page${input.pages > 1 ? "s" : ""}` : "the whole PDF";
  } else if (input.imageDataUrl) {
    const m = input.imageDataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/);
    if (!m) throw new Error("Photos must be JPG, PNG or WebP.");
    content.push({ type: "image", source: { type: "base64", media_type: m[1] as "image/png" | "image/jpeg" | "image/webp" | "image/gif", data: m[2] } });
    coverage = "the whole photo";
  } else {
    const text = (input.text ?? "").trim();
    if (!text) throw new Error("The document is empty.");
    content.push({ type: "text", text: `File: ${input.name}\n\n${text.slice(0, MAX_TEXT_CHARS)}` });
    coverage = text.length > MAX_TEXT_CHARS ? `the first ${Math.round(MAX_TEXT_CHARS / 1000)}k characters` : input.pages ? `all ${input.pages} pages` : "the whole document";
  }
  content.push({
    type: "text",
    text: `Analyse this document (${input.name}).${needsReadText ? " Also put all the readable text of the document in readText (up to about 4,000 words)." : " Leave readText empty."}`,
  });

  const response = await anthropic().messages.parse({
    model: DOC_MODEL,
    max_tokens: 16000,
    system: instructions(hint, language),
    messages: [{ role: "user", content }],
    output_config: { effort: "medium", format: zodOutputFormat(Analysis) },
  });
  if (response.stop_reason === "refusal") throw new Error("This document couldn't be analysed.");
  if (response.stop_reason === "max_tokens") throw new Error("The analysis was too long to finish. Try a smaller document or a specific document type.");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("The analysis came back incomplete. Please try again.");
  return finish({ ...parsed, engine: "Claude Haiku 5.5", coverage });
}

async function askWithClaude(input: AskInput): Promise<string> {
  const response = await anthropic().messages.create({
    model: DOC_MODEL,
    max_tokens: 2000,
    output_config: { effort: "low" },
    system: [
      {
        type: "text",
        text: `You answer questions about one document, using ONLY the document below. Quote numbers and dates exactly and cite the page like "(page 2)" when pages are marked with [Page N]. If the answer isn't in the document, say so plainly. Keep answers under 150 words, in plain sentences. Answer in ${input.language || "the language of the question"}.`,
      },
      // The whole document, cached so follow-up questions are fast and cheap.
      { type: "text", text: `Document "${input.name}":\n\n${input.text.slice(0, MAX_TEXT_CHARS)}`, cache_control: { type: "ephemeral" } },
    ],
    messages: [
      ...(input.history ?? [])
        .filter((m): m is ChatMessage & { role: "user" | "assistant" } => m.role !== "system")
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: input.question },
    ],
  });
  if (response.stop_reason === "refusal") return "Sorry, I can't answer that one.";
  return response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

// ---------------- Groq fallback (first part of the document) ----------------

// About 3,500 tokens of document per request keeps free-tier per-minute limits happy.
const GROQ_TEXT_BUDGET = 14_000;

function groqPrompt(hint: string, language: string, fromImage: boolean) {
  return `${instructions(hint, language)}
Return ONLY a JSON object with these keys: docType, title, summary, overview, contents [{section, pages, summary}], keyPoints [{point, why, pages}], fields [{label, value}], tables [{title, columns, rows}], checks [{label, ok, note}], insights [], risks [{level, text}]${fromImage ? ', readText ("all the text you can read in the image")' : ""}.`;
}

async function analyzeWithGroq(input: AnalyzeInput, language: string, hint: string): Promise<DocAnalysis> {
  if (input.imageDataUrl) {
    const model = visionModel();
    if (!model) throw new Error("Reading photos needs a vision model. Add a Claude or Groq key.");
    const messages: ApiMessage[] = [
      { role: "system", content: groqPrompt(hint, language, true) },
      {
        role: "user",
        content: [
          { type: "text", text: `File: ${input.name}. Extract and analyse this document.` },
          { type: "image_url", image_url: { url: input.imageDataUrl } },
        ],
      },
    ];
    return finish({ ...(parseJsonLoose(await llmChatParts(messages, { models: [model], maxTokens: 2500, temperature: 0.1 })) ?? {}), engine: "Groq", coverage: "the whole photo" });
  }
  const text = (input.text ?? "").trim();
  if (!text) throw new Error("This PDF has no readable text (it is probably scanned). Add a Claude key to read scanned PDFs, or send the pages as photos.");
  const partial = text.length > GROQ_TEXT_BUDGET;
  const body = partial ? `${text.slice(0, GROQ_TEXT_BUDGET)}\n\n[… document continues; only the first part is shown]` : text;
  const raw = await llmChat(
    [
      { role: "system", content: groqPrompt(hint, language, false) },
      { role: "user", content: `File: ${input.name}\n\n${body}` },
    ],
    { json: true, maxTokens: 2500, temperature: 0.1, reasoning: "medium" },
  );
  const pagesSeen = partial ? (body.match(/\[Page (\d+)\]/g) ?? []).length : input.pages;
  return finish({
    ...(parseJsonLoose<Partial<DocAnalysis>>(raw) ?? {}),
    engine: "Groq (free tier)",
    coverage: partial ? `only the first ${pagesSeen ? `${pagesSeen} pages` : "part"} (add a Claude key to read everything)` : input.pages ? `all ${input.pages} pages` : "the whole document",
  });
}

// ---------------- shared ----------------

function finish(parsed: Partial<DocAnalysis>): DocAnalysis {
  if (!parsed?.summary) throw new Error("The AI couldn't analyse this document. Please try again.");
  const list = <T,>(x: unknown, max: number): T[] => (Array.isArray(x) ? (x.slice(0, max) as T[]) : []);
  const str = (x: unknown) => (x === undefined || x === null ? "" : String(x));
  return {
    docType: str(parsed.docType) || "Document",
    title: str(parsed.title || parsed.docType) || "Document",
    summary: str(parsed.summary),
    overview: str(parsed.overview),
    contents: list<DocAnalysis["contents"][number]>(parsed.contents, 30)
      .filter((c) => c && c.section)
      .map((c) => ({ section: str(c.section), pages: str(c.pages), summary: str(c.summary) })),
    keyPoints: list<DocAnalysis["keyPoints"][number]>(parsed.keyPoints, 12)
      .filter((k) => k && k.point)
      .map((k) => ({ point: str(k.point), why: str(k.why), pages: str(k.pages) })),
    fields: list<DocAnalysis["fields"][number]>(parsed.fields, 30)
      .filter((f) => f && f.label && str(f.value).trim() && !/^n\/?a$/i.test(str(f.value)))
      .map((f) => ({ label: str(f.label), value: str(f.value) })),
    tables: list<DocAnalysis["tables"][number]>(parsed.tables, 5)
      .filter((t) => t && Array.isArray(t.columns) && Array.isArray(t.rows) && t.rows.length)
      .map((t) => ({
        title: str(t.title) || "Table",
        columns: t.columns.map(str),
        rows: t.rows.slice(0, 40).map((r) => (Array.isArray(r) ? r.map(str) : [str(r)])),
      })),
    checks: list<DocAnalysis["checks"][number]>(parsed.checks, 10)
      .filter((c) => c && c.label)
      .map((c) => ({ label: str(c.label), ok: !!c.ok, note: str(c.note) })),
    insights: list<string>(parsed.insights, 6).map(str),
    risks: list<DocAnalysis["risks"][number]>(parsed.risks, 10)
      .filter((r) => r && r.text)
      .map((r) => ({ level: (["high", "medium", "low"] as const).includes(r.level) ? r.level : "medium", text: str(r.text) })),
    readText: str(parsed.readText).trim() || undefined,
    engine: str(parsed.engine),
    coverage: str(parsed.coverage),
  };
}

type AnalyzeInput = { name: string; text?: string; pages?: number; pdfBase64?: string; imageDataUrl?: string; hint?: string; language?: string };
type AskInput = { name: string; text: string; question: string; history?: ChatMessage[]; language?: string };

export async function analyzeDocument(input: AnalyzeInput): Promise<DocAnalysis> {
  const language = input.language || "English";
  const hint = input.hint ?? "Auto-detect";
  return claudeConfigured() ? analyzeWithClaude(input, language, hint) : analyzeWithGroq(input, language, hint);
}

export async function askDocument(input: AskInput): Promise<string> {
  if (claudeConfigured()) return askWithClaude(input);
  const excerpts = documentExcerpts([{ kind: "document", name: input.name, text: input.text }], input.question, 7000);
  return llmChat(
    [
      {
        role: "system",
        content: `You answer questions about one document. Use ONLY the excerpts below. Quote numbers and dates exactly and cite the page like "(page 2)" when pages are marked. If the answer isn't in the document, say so plainly. Keep answers under 120 words. Answer in ${input.language || "the language of the question"}.\n\n${excerpts}`,
      },
      ...(input.history ?? []).filter((m) => m.role !== "system").slice(-6),
      { role: "user", content: input.question },
    ],
    { maxTokens: 700, temperature: 0.2 },
  );
}

/** A friendly message for the browser from a Claude SDK error (typed checks, most specific first). */
export function describeDocError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "Claude rejected the API key. Check ANTHROPIC_API_KEY in .env.local.";
  if (err instanceof Anthropic.RateLimitError) return "Claude is busy right now. Please try again in a few seconds.";
  if (err instanceof Anthropic.BadRequestError) return `Claude couldn't read this file: ${err.message}`;
  if (err instanceof Anthropic.APIError) return `Claude API error ${err.status ?? ""}: ${err.message}`;
  return err instanceof Error ? err.message : String(err);
}
