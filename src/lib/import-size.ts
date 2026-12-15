// The browser's copy of the file-size rules in server/ai/import-size.ts (keep both in step): the owner hears
// at once that a file is too long, before it is sent and before an AI import is used. The server checks again.
export const MAX_PDF_PAGES = 10;
export const MAX_CSV_ROWS = 300;

function pdfPages(text: string): number {
  const pageObjects = (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  let counted = 0;
  for (const m of text.matchAll(/\/Type\s*\/Pages[\s\S]{0,200}?\/Count\s+(\d+)|\/Count\s+(\d+)[\s\S]{0,200}?\/Type\s*\/Pages/g)) {
    counted = Math.max(counted, Number(m[1] ?? m[2]));
  }
  return Math.max(pageObjects, counted);
}

/** "pages" / "rows" when a PDF or CSV is longer than one import allows, else null. Photos are always fine. */
export async function fileSizeIssue(file: File): Promise<"pages" | "rows" | null> {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    // latin1 keeps every byte as one character, so the PDF's markers can be found in binary data
    const text = new TextDecoder("latin1").decode(await file.arrayBuffer());
    return pdfPages(text) > MAX_PDF_PAGES ? "pages" : null;
  }
  if (file.type.startsWith("text/") || name.endsWith(".csv")) {
    const lines = (await file.text()).split(/\r?\n/).filter((l) => l.trim() !== "").length;
    return lines - 1 > MAX_CSV_ROWS ? "rows" : null;
  }
  return null;
}
