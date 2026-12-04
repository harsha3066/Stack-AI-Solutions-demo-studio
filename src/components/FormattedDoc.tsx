"use client";

// The Extractor tab's reading view: a document's text laid out as pages with headings, label/value fields,
// real tables and lists, instead of one long block of raw text.
// The layout comes from /api/document-layout (Claude rebuilds tables and wrapped lines). Until it arrives, or when
// it can't be made, basicLayout() gives a simpler layout straight from the text.

import type { DocLayout, LayoutBlock, LayoutPage } from "@/lib/docLayout";

const PAGE_RE = /\[Page (\d+)\]\n?([\s\S]*?)(?=\n*\[Page \d+\]|$)/g;

/** A quick layout from raw text alone: headings, "Label: value" fields, lists and paragraphs. */
export function basicLayout(text: string): DocLayout {
  const marked = [...text.matchAll(PAGE_RE)];
  const parts = marked.length ? marked.map((m) => ({ page: Number(m[1]), text: m[2] })) : [{ page: 1, text }];
  return { paged: marked.length > 0, skipped: [], pages: parts.map((p) => ({ page: p.page, blocks: guessBlocks(p.text) })) };
}

function guessBlocks(text: string): LayoutBlock[] {
  const blocks: LayoutBlock[] = [];
  let para = "";
  let lastLine = "";
  const flush = () => {
    if (para.trim()) blocks.push({ type: "paragraph", text: para.trim() });
    para = "";
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (line.length === 1) continue; // stray extraction noise
    const last = blocks[blocks.length - 1];
    const kv = line.match(/^([A-Za-z][A-Za-z0-9 .&/()'#-]{1,40}?)\s*:\s+(.+)$/);
    if (kv) {
      flush();
      const item = { label: kv[1].trim(), value: kv[2].trim() };
      if (last?.type === "fields") last.items.push(item);
      else blocks.push({ type: "fields", title: "", items: [item] });
      continue;
    }
    const letters = line.replace(/[^A-Za-z]/g, "");
    if (letters.length >= 3 && line.length <= 80 && letters === letters.toUpperCase() && !/[,;]$/.test(line)) {
      flush();
      blocks.push({ type: "heading", text: line });
      continue;
    }
    const li = line.match(/^(?:(\d{1,2})[.)]|[•\-*–])\s+(.+)$/);
    if (li) {
      flush();
      const ordered = !!li[1];
      if (last?.type === "list" && last.ordered === ordered) last.items.push(li[2]);
      else blocks.push({ type: "list", ordered, items: [li[2]] });
      continue;
    }
    // A long line that doesn't end a sentence was wrapped: join it to the next one; keep short lines apart.
    para += para ? (lastLine.length >= 60 && !/[.!?:]$/.test(lastLine) ? " " : "\n") + line : line;
    lastLine = line;
  }
  flush();
  return blocks;
}

/** The AI layout where it has the page, the basic layout for the rest. */
export function combineLayouts(ai: DocLayout | null, basic: DocLayout): DocLayout {
  if (!ai) return basic;
  const byPage = new Map(ai.pages.map((p) => [p.page, p]));
  const pages = basic.pages.map((p) => byPage.get(p.page) ?? p);
  for (const p of ai.pages) if (!pages.some((x) => x.page === p.page)) pages.push(p);
  return { ...ai, pages: pages.sort((a, b) => a.page - b.page) };
}

const NUMERIC = /^[-+(]?\s?(?:₹|Rs\.?|INR|\$|€|£)?\s?[\d,]+(?:\.\d+)?\)?\s?(?:%|Cr|Dr|CR|DR)?$/;

function Table({ block }: { block: Extract<LayoutBlock, { type: "table" }> }) {
  const width = Math.max(block.columns.length, ...block.rows.map((r) => r.length));
  const numericCol = Array.from({ length: width }, (_, ci) => {
    const cells = block.rows.map((r) => (r[ci] ?? "").trim()).filter(Boolean);
    return cells.length > 0 && cells.filter((c) => NUMERIC.test(c)).length / cells.length >= 0.7;
  });
  return (
    <div>
      {(block.title || block.rows.length > 3) && (
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold text-fg">{block.title}</span>
          <span className="shrink-0 text-xs text-fg-faint">
            {block.rows.length} row{block.rows.length === 1 ? "" : "s"}
          </span>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border border-mist">
        <table className="w-full border-collapse text-[13px]">
          {block.columns.some((c) => c.trim()) && (
            <thead>
              <tr className="bg-white/[0.04] text-left text-[11px] uppercase tracking-wider text-fg-faint">
                {Array.from({ length: width }, (_, ci) => (
                  <th key={ci} className={`whitespace-nowrap border-b border-mist px-3 py-2 font-medium ${numericCol[ci] ? "text-right" : ""}`}>
                    {block.columns[ci] ?? ""}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {block.rows.map((r, ri) => (
              <tr key={ri} className="border-b border-mist/50 last:border-0 even:bg-white/[0.02] hover:bg-brand-900/30">
                {Array.from({ length: width }, (_, ci) => (
                  <td
                    key={ci}
                    className={`px-3 py-2 align-top ${numericCol[ci] ? "text-right tabular-nums text-fg" : "text-fg-muted"} ${
                      numericCol[ci] || (r[ci] ?? "").length <= 16 ? "whitespace-nowrap" : ""
                    } ${ci === 0 ? "text-fg" : ""}`}
                  >
                    {r[ci] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Block({ block, first }: { block: LayoutBlock; first: boolean }) {
  switch (block.type) {
    case "heading":
      return (
        <h3 className={`border-l-[3px] border-brand-400 pl-3 font-semibold tracking-tight text-fg ${first ? "text-lg" : "pt-2 text-[15px]"}`}>
          {block.text}
        </h3>
      );
    case "paragraph":
      return <p className="whitespace-pre-line text-[14px] leading-relaxed text-fg-muted">{block.text}</p>;
    case "fields":
      return (
        <div>
          {block.title && <div className="mb-2 text-sm font-semibold text-fg">{block.title}</div>}
          <dl className="grid gap-px overflow-hidden rounded-lg border border-mist bg-mist sm:grid-cols-2 xl:grid-cols-3">
            {block.items.map((f, i) => (
              <div key={i} className="bg-night px-3.5 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-fg-faint">{f.label}</dt>
                <dd className="mt-0.5 break-words text-sm text-fg">{f.value}</dd>
              </div>
            ))}
            {/* fill the last row so the grid has no gap */}
            {block.items.length % 2 === 1 && <div className="hidden bg-night sm:block xl:hidden" />}
            {Array.from({ length: (3 - (block.items.length % 3)) % 3 }, (_, i) => (
              <div key={`pad-${i}`} className="hidden bg-night xl:block" />
            ))}
          </dl>
        </div>
      );
    case "table":
      return <Table block={block} />;
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className="space-y-1.5">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-fg-muted">
              {block.ordered ? (
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-800 text-[11px] font-semibold text-brand-200">{i + 1}</span>
              ) : (
                <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
              )}
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </Tag>
      );
    }
    case "note":
      return <p className="border-t border-mist/60 pt-2 text-xs italic leading-relaxed text-fg-faint">{block.text}</p>;
  }
}

function Page({ page, label, total }: { page: LayoutPage; label: string; total: number }) {
  return (
    <section id={`doc-page-${page.page}`} className="scroll-mt-24 rounded-xl border border-mist bg-white/[0.015] p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-3">
        <span className="rounded-full border border-mist bg-night px-2.5 py-0.5 text-[11px] font-medium text-fg-faint">
          {label} {page.page}
          {total > 1 ? ` of ${total}` : ""}
        </span>
        <span className="h-px flex-1 bg-mist/70" />
      </div>
      {page.blocks.length ? (
        <div className="space-y-4">
          {page.blocks.map((b, i) => (
            <Block key={i} block={b} first={i === 0} />
          ))}
        </div>
      ) : (
        <p className="text-sm italic text-fg-faint">No text on this page.</p>
      )}
    </section>
  );
}

export function FormattedDoc({ layout }: { layout: DocLayout }) {
  const label = layout.paged ? "Page" : "Part";
  const total = layout.pages.length;
  return (
    <div className="space-y-4">
      {total > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-fg-faint">Jump to</span>
          {layout.pages.map((p) => (
            <button
              key={p.page}
              onClick={() => document.getElementById(`doc-page-${p.page}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="rounded-md border border-mist px-2 py-0.5 text-xs text-fg-muted transition hover:border-brand-400/60 hover:text-fg"
            >
              {layout.paged ? p.page : `${label} ${p.page}`}
            </button>
          ))}
        </div>
      )}
      {layout.pages.map((p) => (
        <Page key={p.page} page={p} label={label} total={total} />
      ))}
    </div>
  );
}
