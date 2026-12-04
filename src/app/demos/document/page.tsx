"use client";

// Document Extractor & Analyzer: upload a PDF, Word file, text file or a photo/scan of a document.
// The AI detects the type, extracts key fields and tables, checks the numbers, lists insights,
// and answers questions about it. Results can be downloaded as JSON or CSV.

import { Fragment, type ReactNode, useMemo, useRef, useState } from "react";
import { DemoShell, useStatus } from "@/components/DemoShell";
import { FormattedDoc, basicLayout, combineLayouts } from "@/components/FormattedDoc";
import { postJson } from "@/lib/client";
import type { DocAnalysis } from "@/lib/docAi";
import type { DocLayout } from "@/lib/docLayout";

const DOC_TYPES = ["Auto-detect", "Invoice / bill", "Contract / agreement", "Resume / CV", "Bank statement", "Medical / lab report", "Purchase order", "Report / policy"];
const LANGS = ["English", "Hindi", "Telugu"];
const ACCEPT = ".pdf,.docx,.txt,.md,.csv,.json,image/png,image/jpeg,image/webp";

const SAMPLES = [
  { file: "Sample-Invoice-Apex.pdf", label: "🧾 Invoice", hint: "Invoice / bill" },
  { file: "Sample-Office-Rental-Agreement.pdf", label: "📜 Rental agreement", hint: "Contract / agreement" },
  { file: "Sample-Resume-Data-Scientist.pdf", label: "👤 Resume", hint: "Resume / CV" },
  { file: "Sample-Bank-Statement.pdf", label: "🏦 Bank statement", hint: "Bank statement" },
  { file: "Sample-Lab-Report.pdf", label: "🧪 Lab report", hint: "Medical / lab report" },
];

type LoadedDoc = {
  name: string;
  size: number;
  url: string;
  kind: "pdf" | "docx" | "text" | "image";
  text?: string;
  pages?: number;
  imageDataUrl?: string;
  /** The PDF itself (base64), so Claude can read every page, tables and scans included. */
  pdfBase64?: string;
};

/** File -> base64 (without the data: prefix). */
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Couldn't read the file."));
    reader.readAsDataURL(file);
  });
}
type QA = { role: "user" | "assistant"; content: string };


/** Resizes a photo to at most 1600 px and returns a JPEG data URL (small enough for the vision model). */
async function photoToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.9);
}

function formatBytes(n: number) {
  return n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function bold(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g).map((p, i) =>
    /^\*\*[^*]+\*\*$/.test(p) ? <strong key={i}>{p.slice(2, -2)}</strong> : /^\*[^*]+\*$/.test(p) ? <strong key={i}>{p.slice(1, -1)}</strong> : <Fragment key={i}>{p}</Fragment>,
  );
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export default function DocumentDemo() {
  const [hint, setHint] = useState("Auto-detect");
  const [language, setLanguage] = useState("English");
  const [doc, setDoc] = useState<LoadedDoc | null>(null);
  const [phase, setPhase] = useState<"idle" | "reading" | "analyzing" | "done">("idle");
  const [result, setResult] = useState<DocAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [view, setView] = useState<"extractor" | "analyzer">("analyzer");
  const [copied, setCopied] = useState(false);
  const [textMode, setTextMode] = useState<"formatted" | "plain">("formatted");
  const [layout, setLayout] = useState<DocLayout | null>(null);
  const [layoutState, setLayoutState] = useState<"idle" | "working" | "done" | "failed">("idle");
  const layoutRun = useRef(0);
  const [qa, setQa] = useState<QA[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const runRef = useRef(0); // bumped by "remove", so a finished analysis of a removed file is ignored
  const status = useStatus();
  const claude = !!status?.sandwich?.claude;

  const busy = phase === "reading" || phase === "analyzing";
  const docText = doc?.text ?? result?.readText ?? "";
  const showTabs = !!doc || busy;
  const basic = useMemo(() => (docText ? basicLayout(docText) : null), [docText]);
  const shownLayout = basic ? combineLayouts(layout, basic) : null;

  function resetLayout() {
    layoutRun.current++;
    setLayout(null);
    setLayoutState("idle");
  }

  /** Asks the AI to lay the text out (headings, fields, tables); the basic layout shows until it arrives. */
  async function structure(name: string, text: string) {
    const run = ++layoutRun.current;
    setLayout(null);
    if (!claude) return setLayoutState("failed");
    setLayoutState("working");
    try {
      const l = await postJson<DocLayout>("/api/document-layout", { name, text });
      if (run !== layoutRun.current) return;
      setLayout(l);
      setLayoutState("done");
    } catch {
      if (run !== layoutRun.current) return;
      setLayoutState("failed");
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(docText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Couldn't copy to the clipboard.");
    }
  }

  async function analyze(d: LoadedDoc, typeHint = hint) {
    const run = ++runRef.current;
    setPhase("analyzing");
    setError(null);
    setResult(null);
    setQa([]);
    try {
      const r = await postJson<DocAnalysis>("/api/document-analyze", {
        name: d.name,
        text: d.text,
        pages: d.pages,
        pdfBase64: d.pdfBase64,
        imageDataUrl: d.imageDataUrl,
        hint: typeHint,
        language,
      });
      if (run !== runRef.current) return;
      setResult(r);
      setPhase("done");
      // Photos and scans have no text layer: lay out the text the AI read instead.
      if (!d.text && r.readText) void structure(d.name, r.readText);
    } catch (err) {
      if (run !== runRef.current) return;
      setError((err as Error).message);
      setPhase("idle");
    }
  }

  /** ✕: forget the file and its analysis. */
  function removeDoc() {
    runRef.current++;
    resetLayout();
    if (doc) URL.revokeObjectURL(doc.url);
    setDoc(null);
    setResult(null);
    setQa([]);
    setQuestion("");
    setError(null);
    setPhase("idle");
  }

  async function load(file: File, typeHint = hint) {
    if (busy) return;
    setError(null);
    if (file.size > 15 * 1024 * 1024) return setError("That file is larger than 15 MB.");
    if (doc) URL.revokeObjectURL(doc.url);
    const url = URL.createObjectURL(file);
    const run = ++runRef.current;
    setPhase("reading");
    setResult(null);
    resetLayout();
    try {
      let d: LoadedDoc;
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (file.type.startsWith("image/")) {
        d = { name: file.name, size: file.size, url, kind: "image", imageDataUrl: await photoToDataUrl(file) };
      } else {
        // Text for questions and page count; with Claude the PDF itself is also sent, so every page is read.
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/extract", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        const pdfBase64 = isPdf && claude ? await fileToBase64(file) : undefined;
        if (!res.ok && !pdfBase64) throw new Error(data?.error || `Couldn't read the file (${res.status}).`);
        // A scanned PDF has no text layer: Claude still reads its pages as images.
        d = res.ok
          ? { name: file.name, size: file.size, url, kind: data.kind, text: data.text, pages: data.pages, pdfBase64 }
          : { name: file.name, size: file.size, url, kind: "pdf", pdfBase64 };
      }
      if (run !== runRef.current) return;
      setDoc(d);
      if (d.text) void structure(d.name, d.text); // runs alongside the analysis
      await analyze(d, typeHint);
    } catch (err) {
      setError((err as Error).message);
      setPhase("idle");
    }
  }

  async function loadSample(s: (typeof SAMPLES)[number]) {
    setHint(s.hint);
    try {
      const res = await fetch(`/samples/${s.file}`);
      if (!res.ok) throw new Error(`Couldn't load the sample (${res.status}).`);
      await load(new File([await res.blob()], s.file, { type: "application/pdf" }), s.hint);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function ask(q: string) {
    const text = q.trim();
    if (!text || !docText || asking) return;
    setQuestion("");
    setAsking(true);
    const history = qa.slice(-6);
    setQa((h) => [...h, { role: "user", content: text }]);
    try {
      const { answer } = await postJson<{ answer: string }>("/api/document-ask", { name: doc?.name, text: docText, question: text, history });
      setQa((h) => [...h, { role: "assistant", content: answer }]);
    } catch (err) {
      setQa((h) => [...h, { role: "assistant", content: `⚠️ ${(err as Error).message}` }]);
    } finally {
      setAsking(false);
    }
  }

  function exportJson() {
    if (!result || !doc) return;
    const { readText: _ignored, ...data } = result;
    void _ignored;
    download(`${doc.name.replace(/\.[^.]+$/, "")}-extracted.json`, JSON.stringify({ file: doc.name, ...data }, null, 2), "application/json");
  }

  function exportCsv() {
    if (!result || !doc) return;
    const lines = ["Field,Value", ...result.fields.map((f) => `${csvCell(f.label)},${csvCell(f.value)}`)];
    for (const t of result.tables) {
      lines.push("", csvCell(t.title), t.columns.map(csvCell).join(","), ...t.rows.map((r) => r.map(csvCell).join(",")));
    }
    download(`${doc.name.replace(/\.[^.]+$/, "")}-extracted.csv`, lines.join("\n"), "text/csv");
  }

  const suggestions: Record<string, string[]> = {
    invoice: ["When is the payment due and what is the late fee?", "Which item costs the most?", "Is the total correct?"],
    agreement: ["What happens if we leave in the first year?", "How much will rent be in year 3?", "Who pays for repairs?"],
    contract: ["What happens if we leave in the first year?", "What is the notice period?", "Who pays for repairs?"],
    resume: ["Is this candidate a fit for a senior ML role?", "Are there any gaps in the work history?", "Write 3 interview questions"],
    statement: ["What are the recurring payments?", "Which transaction looks unusual?", "How much was spent in total?"],
    report: ["Which results are outside the normal range?", "Explain the cholesterol results simply", "What should I ask my doctor?"],
  };
  const docType = (result?.docType ?? "").toLowerCase();
  const quick = Object.entries(suggestions).find(([k]) => docType.includes(k))?.[1] ?? ["Summarize this in 3 points", "What are the key dates?", "What are the main obligations?"];

  return (
    <DemoShell
      title="Document Extractor & Analyzer"
      subtitle="Upload an invoice, contract, resume, bank statement, lab report or a photo of any document. The AI extracts the key fields and tables, checks the numbers and answers your questions."
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        {/* ---------- Left: upload ---------- */}
        <aside className="space-y-4">
          <div className="card space-y-4 p-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) load(f);
              }}
              onClick={() => !busy && inputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
                dragOver ? "border-brand-400 bg-brand-900/60" : "border-graphite hover:border-brand-400/60 hover:bg-white/[0.02]"
              }`}
            >
              <span className="text-3xl">📄</span>
              <span className="font-medium text-fg">Drop a document here or click to upload</span>
              <span className="text-xs text-fg-faint">PDF, Word, TXT, CSV or a photo (JPG, PNG) · up to 15 MB</span>
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) load(f);
                }}
              />
            </div>

            <div>
              <div className="label">Or try a sample</div>
              <div className="flex flex-wrap gap-2">
                {SAMPLES.map((s) => (
                  <button key={s.file} onClick={() => loadSample(s)} disabled={busy} className="btn-ghost py-1.5 text-sm">
                    {s.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-fg-faint">Sample files are fictional. Nothing you upload is stored.</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Document type</label>
                <select value={hint} onChange={(e) => setHint(e.target.value)} className="input py-2">
                  {DOC_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Answer in</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value)} className="input py-2">
                  {LANGS.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {doc && (
            <div className="card p-4">
              <div className="flex items-center gap-3">
                {doc.kind === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={doc.url} alt="" className="h-14 w-12 rounded object-cover" />
                ) : (
                  <span className="flex h-14 w-12 items-center justify-center rounded bg-[#e5484d] text-[11px] font-bold text-white">
                    {(doc.name.split(".").pop() ?? "").toUpperCase().slice(0, 4)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <a href={doc.url} target="_blank" rel="noreferrer" className="block truncate text-sm text-fg hover:underline" title="Open the file">
                    {doc.name}
                  </a>
                  <div className="text-xs text-fg-faint">
                    {[doc.pages ? `${doc.pages} page${doc.pages > 1 ? "s" : ""}` : null, doc.kind === "image" ? "photo, read by vision AI" : null, formatBytes(doc.size)]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <button
                  onClick={removeDoc}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-mist text-fg-muted transition hover:border-red-400/60 hover:bg-red-500/10 hover:text-red-300"
                  aria-label="Remove this file"
                  title="Remove this file"
                >
                  ✕
                </button>
              </div>
              <button onClick={() => analyze(doc)} disabled={busy} className="btn-ghost mt-3 w-full py-1.5 text-sm">
                ↻ Analyse again
              </button>
            </div>
          )}
        </aside>

        {/* ---------- Right: results ---------- */}
        <section className="min-w-0 space-y-4">
          {error && (
            <div className="flex items-center justify-between rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2 text-sm text-red-200">
              <span>⚠️ {error}</span>
              <button onClick={() => setError(null)}>✕</button>
            </div>
          )}

          {showTabs && (
            <div className="card flex gap-1 p-1.5" role="tablist">
              {(
                [
                  { id: "extractor", label: "📝 Extractor", working: phase === "reading" },
                  { id: "analyzer", label: "🔍 Analyzer", working: busy },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={view === t.id}
                  onClick={() => setView(t.id)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                    view === t.id ? "bg-brand-700 text-white" : "text-fg-muted hover:bg-white/[0.04] hover:text-fg"
                  }`}
                >
                  {t.label}
                  {t.working && <span className="h-2 w-2 animate-pulse rounded-full bg-brand-300" />}
                </button>
              ))}
            </div>
          )}

          {/* ---------- Extractor: the document's text ---------- */}
          {showTabs && view === "extractor" && (
            <div className="card p-5">
              {phase === "reading" ? (
                <div className="space-y-3">
                  <div className="text-sm text-fg-muted">Extracting text…</div>
                  <div className="shimmer h-64 rounded-lg" />
                </div>
              ) : docText ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-lg font-semibold tracking-tight text-fg">Extracted text</div>
                      <div className="text-xs text-fg-faint">
                        {[
                          doc?.pages ? `${doc.pages} page${doc.pages > 1 ? "s" : ""}` : null,
                          `${docText.trim().split(/\s+/).length.toLocaleString()} words`,
                          `${docText.length.toLocaleString()} characters`,
                          !doc?.text ? "read by AI" : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={copyText} className="btn-ghost py-1.5 text-sm">
                        {copied ? "✓ Copied" : "⧉ Copy"}
                      </button>
                      <button
                        onClick={() => download(`${(doc?.name ?? "document").replace(/\.[^.]+$/, "")}-text.txt`, docText, "text/plain")}
                        className="btn-ghost py-1.5 text-sm"
                      >
                        ⬇ TXT
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-mist/70 py-3">
                    <div className="flex rounded-lg border border-mist p-0.5" role="tablist" aria-label="Text view">
                      {(
                        [
                          { id: "formatted", label: "Formatted" },
                          { id: "plain", label: "Plain text" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          role="tab"
                          aria-selected={textMode === m.id}
                          onClick={() => setTextMode(m.id)}
                          className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                            textMode === m.id ? "bg-white/[0.08] text-fg" : "text-fg-faint hover:text-fg"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    {textMode === "formatted" && (
                      <span className="flex items-center gap-2 text-xs text-fg-faint">
                        {layoutState === "working" ? (
                          <>
                            <span className="h-2 w-2 animate-pulse rounded-full bg-brand-300" />
                            Rebuilding tables and layout with AI…
                          </>
                        ) : layoutState === "done" ? (
                          <>
                            <span className="text-brand-300">✨</span>
                            Layout rebuilt by AI · wording unchanged
                            {layout?.skipped.length ? ` · ${layout.skipped.length} long page${layout.skipped.length > 1 ? "s" : ""} in basic layout` : ""}
                          </>
                        ) : layoutState === "failed" ? (
                          "Basic layout"
                        ) : null}
                      </span>
                    )}
                  </div>
                  {textMode === "formatted" && shownLayout ? (
                    <div className={`mt-4 transition-opacity ${layoutState === "working" ? "opacity-80" : ""}`}>
                      <FormattedDoc layout={shownLayout} />
                    </div>
                  ) : (
                    <pre className="mt-4 max-h-[75vh] overflow-y-auto whitespace-pre-wrap rounded-lg bg-night/60 p-4 font-mono text-[12px] leading-relaxed text-fg-muted">
                      {docText}
                    </pre>
                  )}
                </>
              ) : (
                <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 text-center">
                  <span className="text-3xl">📝</span>
                  <p className="max-w-md text-sm text-fg-muted">
                    {busy
                      ? "This file has no text layer (a photo or scan). The AI is reading it now, and its text will appear here when the analysis finishes."
                      : "No text could be extracted from this file."}
                  </p>
                </div>
              )}
            </div>
          )}

          {!showTabs && phase === "idle" && !result && (
            <div className="card flex min-h-[420px] flex-col items-center justify-center gap-3 p-8 text-center">
              <span className="text-4xl">🔍</span>
              <h2 className="text-xl font-semibold text-fg">Extract, check and understand any document</h2>
              <p className="max-w-lg text-sm text-fg-muted">
                Upload a file or pick a sample. You&apos;ll get what the document is about, what&apos;s inside section by section, the key
                points to pay attention to, the key fields and tables, automatic checks (do the totals add up?), insights, and a chat to ask
                anything about it.
              </p>
            </div>
          )}

          {busy && view === "analyzer" && (
            <div className="card space-y-3 p-5">
              <div className="text-sm text-fg-muted">
                {phase === "reading"
                  ? "Opening the document…"
                  : claude
                    ? `Claude is reading ${doc?.pages ? `all ${doc.pages} page${doc.pages > 1 ? "s" : ""}` : "the whole document"} and analysing it (usually 15-40 seconds)…`
                    : "Extracting fields and analysing…"}
              </div>
              <div className="shimmer h-8 rounded-lg" />
              <div className="shimmer h-40 rounded-lg" />
              <div className="shimmer h-24 rounded-lg" />
            </div>
          )}

          {result && phase === "done" && view === "analyzer" && (
            <>
              <div className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="badge border-brand-400/40 bg-brand-900 text-brand-300">{result.docType}</span>
                    <h2 className="mt-2 text-xl font-semibold tracking-tight text-fg">{result.title}</h2>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={exportJson} className="btn-ghost py-1.5 text-sm">
                      ⬇ JSON
                    </button>
                    <button onClick={exportCsv} className="btn-ghost py-1.5 text-sm">
                      ⬇ CSV
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-fg-muted">{result.summary}</p>
                {result.engine && (
                  <p className="mt-2 text-xs text-fg-faint">
                    Read by {result.engine}
                    {result.coverage ? ` · ${result.coverage}` : ""}
                  </p>
                )}
              </div>

              {result.overview && (
                <div className="card p-5">
                  <div className="font-semibold text-fg">What this document is about</div>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-fg-muted">{result.overview}</p>
                </div>
              )}

              {(result.keyPoints.length > 0 || result.contents.length > 0) && (
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                  {result.keyPoints.length > 0 && (
                    <div className="card p-5">
                      <div className="font-semibold text-fg">Key points to pay attention to</div>
                      <ol className="mt-3 space-y-3">
                        {result.keyPoints.map((k, i) => (
                          <li key={i} className="flex gap-3">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-800 text-xs font-semibold text-brand-200">
                              {i + 1}
                            </span>
                            <span className="min-w-0 text-sm">
                              <span className="text-fg">{k.point}</span>
                              {k.pages && <span className="ml-1.5 text-xs text-brand-300">p. {k.pages}</span>}
                              {k.why && <span className="mt-0.5 block text-xs leading-relaxed text-fg-muted">{k.why}</span>}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {result.contents.length > 0 && (
                    <div className="card p-5">
                      <div className="font-semibold text-fg">What&apos;s inside</div>
                      <ul className="mt-3 space-y-2.5">
                        {result.contents.map((c, i) => (
                          <li key={i} className="border-l-2 border-brand-700 pl-3 text-sm">
                            <span className="text-fg">{c.section}</span>
                            {c.pages && <span className="ml-1.5 text-xs text-fg-faint">p. {c.pages}</span>}
                            {c.summary && <span className="block text-xs leading-relaxed text-fg-muted">{c.summary}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                {result.fields.length > 0 && (
                  <div className="card overflow-hidden">
                    <div className="border-b border-mist px-5 py-3 font-semibold text-fg">Extracted fields</div>
                    <table className="w-full text-sm">
                      <tbody>
                        {result.fields.map((f, i) => (
                          <tr key={`${f.label}-${i}`} className="border-b border-mist/60 last:border-0">
                            <td className="w-[42%] px-5 py-2 align-top text-fg-faint">{f.label}</td>
                            <td className="px-5 py-2 text-fg">{f.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-4">
                  {result.checks.length > 0 && (
                    <div className="card p-5">
                      <div className="mb-3 font-semibold text-fg">Automatic checks</div>
                      <ul className="space-y-2.5">
                        {result.checks.map((c, i) => (
                          <li key={i} className="flex gap-3 text-sm">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                c.ok ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
                              }`}
                            >
                              {c.ok ? "✓" : "✗"}
                            </span>
                            <span>
                              <span className="text-fg">{c.label}</span>
                              {c.note && <span className="block text-xs text-fg-muted">{c.note}</span>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {result.insights.length > 0 && (
                    <div className="card p-5">
                      <div className="mb-3 font-semibold text-fg">Insights</div>
                      <ul className="space-y-1.5 text-sm text-fg-muted">
                        {result.insights.map((t, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="text-brand-400">💡</span>
                            {t}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {result.tables.map((t, ti) => (
                <div key={ti} className="card overflow-hidden">
                  <div className="border-b border-mist px-5 py-3 font-semibold text-fg">{t.title}</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-mist bg-night/40 text-left text-xs uppercase tracking-wider text-fg-faint">
                          {t.columns.map((c, ci) => (
                            <th key={ci} className="whitespace-nowrap px-4 py-2 font-medium">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {t.rows.map((r, ri) => (
                          <tr key={ri} className="border-b border-mist/50 last:border-0">
                            {r.map((c, ci) => (
                              <td key={ci} className="px-4 py-2 text-fg-muted">
                                {c}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

              {/* Ask the document */}
              {docText && (
                <div className="card p-5">
                  <div className="font-semibold text-fg">Ask this document</div>
                  <p className="text-xs text-fg-faint">Answers come only from the document, with page numbers.</p>
                  {qa.length > 0 && (
                    <div className="mt-3 max-h-[380px] space-y-2 overflow-y-auto">
                      {qa.map((m, i) => (
                        <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${
                              m.role === "user" ? "bg-brand-700 text-white" : "border border-mist bg-night/60 text-fg-muted"
                            }`}
                          >
                            {bold(m.content)}
                          </div>
                        </div>
                      ))}
                      {asking && <div className="shimmer h-9 w-40 rounded-2xl" />}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {quick.map((q) => (
                      <button key={q} onClick={() => ask(q)} disabled={asking} className="rounded-full border border-mist px-3 py-1 text-xs text-fg-muted hover:border-graphite hover:text-fg disabled:opacity-50">
                        {q}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      ask(question);
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask anything about this document…" className="input" />
                    <button type="submit" disabled={asking || !question.trim()} className="btn shrink-0">
                      Ask
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </DemoShell>
  );
}
