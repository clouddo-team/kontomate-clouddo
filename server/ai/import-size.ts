// How big one imported file may be (owner decision 02.12.2026). One AI call reads the whole file and writes every
// row back, so a yearly statement (75 pages, hundreds of rows) ran past the time limit. One file = about a month:
// a PDF of at most 10 pages, a CSV of at most 300 rows. The same rules run in the browser (src/lib/import-size.ts)
// so the owner hears it at once; this copy is the one that counts, and runs before the AI is called.
export const MAX_PDF_PAGES = 10;
export const MAX_CSV_ROWS = 300;

/**
 * Pages of a PDF from its raw bytes (latin1 text): the larger of the page objects found and the page tree's
 * /Count. Both can sit in compressed object streams; then 0 comes back and the page count of the
 * extracted text decides (server/ai/import.ts).
 */
export function pdfPages(text: string): number {
  const pageObjects = (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  let counted = 0;
  for (const m of text.matchAll(/\/Type\s*\/Pages[\s\S]{0,200}?\/Count\s+(\d+)|\/Count\s+(\d+)[\s\S]{0,200}?\/Type\s*\/Pages/g)) {
    counted = Math.max(counted, Number(m[1] ?? m[2]));
  }
  return Math.max(pageObjects, counted);
}

/** Data rows of a CSV: non-empty lines minus the header. */
export function csvRows(text: string): number {
  return Math.max(text.split(/\r?\n/).filter((l) => l.trim() !== "").length - 1, 0);
}

/** "pages" / "rows" when the file is over the limit, else null. Images are one page by nature. */
export function sizeIssue(mime: string, text: string): "pages" | "rows" | null {
  if (mime === "application/pdf") return pdfPages(text) > MAX_PDF_PAGES ? "pages" : null;
  if (mime.startsWith("text/") || mime === "application/vnd.ms-excel") return csvRows(text) > MAX_CSV_ROWS ? "rows" : null;
  return null;
}

/** Calendar months the rows' dates cover ("YYYY-MM-DD…" only); an import counts one per month. */
export function monthsCovered(rows: unknown): number {
  if (!Array.isArray(rows)) return 1;
  const months = new Set<string>();
  for (const r of rows) {
    const d = (r as { date?: unknown })?.date;
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)) months.add(d.slice(0, 7));
  }
  return Math.max(months.size, 1);
}
