// Excel and XML statements become CSV text in the browser (04.12.2026: DSK, Bulgaria's largest bank, offers
// Excel, Word and XML downloads). The import then goes the CSV way it always went: /api/import-extract sees a
// text/csv file, and the row limit (MAX_CSV_ROWS) applies as for a CSV.
// No library: an .xlsx is a ZIP of XML files, read with the browser's own DecompressionStream and DOMParser.
//   .xlsx              → the first worksheet (shared strings, inline strings, numbers; date cells as YYYY-MM-DD)
//   .xls saved as HTML or XML (what many banks call "Excel") → its first table
//   .xls in the old binary format → not readable here: the error asks for .xlsx, CSV or PDF
//   .xml               → the repeating records (the element whose children repeat most), one row each

export class SpreadsheetError extends Error {}

const lower = (f: File) => f.name.toLowerCase();
export const isSpreadsheet = (f: File) => /\.(xlsx|xls|xml)$/.test(lower(f));

/** A CSV copy of an Excel or XML file (same name, type text/csv); any other file comes back as it is. */
export async function asImportable(file: File): Promise<File> {
  if (!isSpreadsheet(file)) return file;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let rows: string[][];
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) rows = await xlsxRows(bytes);          // "PK": a ZIP, so .xlsx
  else if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new SpreadsheetError("old_xls"); // binary .xls (BIFF)
  else {
    const text = decode(bytes);
    rows = /<table[\s>]/i.test(text) ? htmlTableRows(text) : xmlRows(text);
  }
  rows = rows.map((r) => r.map((c) => c.replace(/\s+/g, " ").trim())).filter((r) => r.some((c) => c !== ""));
  if (!rows.length) throw new SpreadsheetError("empty");
  return new File([toCsv(rows)], file.name, { type: "text/csv" });
}

function decode(bytes: Uint8Array): string {
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 200));
  const enc = /encoding=["']([\w-]+)["']/i.exec(head)?.[1] ?? /charset=["']?([\w-]+)/i.exec(head)?.[1] ?? "utf-8";
  try { return new TextDecoder(enc).decode(bytes); } catch { return new TextDecoder("utf-8").decode(bytes); }
}

function toCsv(rows: string[][]): string {
  const width = Math.max(...rows.map((r) => r.length));
  const cell = (c: string) => (/[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return rows.map((r) => Array.from({ length: width }, (_, i) => cell(r[i] ?? "")).join(",")).join("\n");
}

function parseXml(text: string, type: DOMParserSupportedType = "application/xml"): Document {
  const doc = new DOMParser().parseFromString(text, type);
  if (type === "application/xml" && doc.getElementsByTagName("parsererror").length) throw new SpreadsheetError("bad_xml");
  return doc;
}

// ---- XML: the records are the children of the element whose children share one name most often ----------------
function xmlRows(text: string): string[][] {
  const doc = parseXml(text);
  let best: Element[] = [];
  for (const el of Array.from(doc.getElementsByTagName("*"))) {
    const counts = new Map<string, Element[]>();
    for (const ch of Array.from(el.children)) counts.set(ch.localName, [...(counts.get(ch.localName) ?? []), ch]);
    for (const list of counts.values()) if (list.length > best.length) best = list;
  }
  if (best.length < 1) throw new SpreadsheetError("empty");
  const records = best.map(flatten);
  const cols: string[] = [];
  for (const r of records) for (const k of r.keys()) if (!cols.includes(k)) cols.push(k);
  return [cols, ...records.map((r) => cols.map((c) => r.get(c) ?? ""))];
}

/** A record's leaf values and attributes by path ("Amount", "Counterparty/Name", "@currency"). */
function flatten(el: Element): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (e: Element, path: string) => {
    for (const a of Array.from(e.attributes)) out.set(path ? `${path}/@${a.localName}` : `@${a.localName}`, a.value);
    if (!e.children.length) { if (path) out.set(path, e.textContent ?? ""); return; }
    for (const ch of Array.from(e.children)) walk(ch, path ? `${path}/${ch.localName}` : ch.localName);
  };
  walk(el, "");
  return out;
}

// ---- "Excel" that is really an HTML table ----------------------------------------------------------------------
function htmlTableRows(text: string): string[][] {
  const doc = parseXml(text, "text/html");
  const tables = Array.from(doc.querySelectorAll("table"));
  const table = tables.sort((a, b) => b.rows.length - a.rows.length)[0];
  if (!table) throw new SpreadsheetError("empty");
  return Array.from(table.rows).map((tr) => Array.from(tr.cells).map((td) => td.textContent ?? ""));
}

// ---- .xlsx -------------------------------------------------------------------------------------------------------
async function xlsxRows(bytes: Uint8Array): Promise<string[][]> {
  const zip = readZip(bytes);
  const read = async (path: string) => { const e = zip.get(path); return e ? await e() : null; };
  // The first sheet in the workbook's order, through its relationship; else the first sheet file.
  let sheetPath = "";
  const wb = await read("xl/workbook.xml");
  const rels = await read("xl/_rels/workbook.xml.rels");
  if (wb && rels) {
    const first = parseXml(wb).getElementsByTagName("sheet")[0];
    const rid = first?.getAttribute("r:id") ?? first?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const target = Array.from(parseXml(rels).getElementsByTagName("Relationship")).find((r) => r.getAttribute("Id") === rid)?.getAttribute("Target");
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  if (!zip.has(sheetPath)) sheetPath = [...zip.keys()].filter((k) => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort()[0] ?? "";
  const sheet = await read(sheetPath);
  if (!sheet) throw new SpreadsheetError("empty");

  const sharedXml = await read("xl/sharedStrings.xml");
  const shared = sharedXml ? Array.from(parseXml(sharedXml).getElementsByTagName("si")).map((si) =>
    Array.from(si.getElementsByTagName("t")).map((t) => t.textContent ?? "").join("")) : [];
  const dateStyles = await xlsxDateStyles(await read("xl/styles.xml"));

  const rows: string[][] = [];
  for (const row of Array.from(parseXml(sheet).getElementsByTagName("row"))) {
    const out: string[] = [];
    let next = 0;
    for (const c of Array.from(row.getElementsByTagName("c"))) {
      const ref = c.getAttribute("r");
      const col = ref ? colIndex(ref) : next;
      next = col + 1;
      const type = c.getAttribute("t");
      const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
      let value: string;
      if (type === "s") value = shared[Number(v)] ?? "";
      else if (type === "inlineStr") value = Array.from(c.getElementsByTagName("t")).map((t) => t.textContent ?? "").join("");
      else if (type === "b") value = v === "1" ? "TRUE" : "FALSE";
      else if (type !== "str" && type !== "e" && v !== "" && dateStyles.has(Number(c.getAttribute("s") ?? -1))) value = excelDate(Number(v));
      else value = v;
      out[col] = value;
    }
    rows.push(Array.from(out, (x) => x ?? ""));
  }
  return rows;
}

const colIndex = (ref: string) => [...(/^[A-Z]+/.exec(ref)?.[0] ?? "A")].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/** Excel's serial day (1900 system, its leap-year quirk included) as YYYY-MM-DD, with the time when there is one. */
function excelDate(serial: number): string {
  if (!Number.isFinite(serial)) return String(serial);
  const ms = Math.round((serial - 25569) * 86400000);
  const d = new Date(ms);
  const day = d.toISOString().slice(0, 10);
  return serial % 1 ? `${day} ${d.toISOString().slice(11, 16)}` : day;
}

/** Indexes of cell styles that show a date: the built-in date formats, or a custom format with d/m/y in it. */
async function xlsxDateStyles(xml: string | null): Promise<Set<number>> {
  const out = new Set<number>();
  if (!xml) return out;
  const doc = parseXml(xml);
  const custom = new Map<number, string>();
  for (const f of Array.from(doc.getElementsByTagName("numFmt"))) custom.set(Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? "");
  const isDate = (id: number) => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (id >= 27 && id <= 36)
    || /[dy]|(^|[^h])m/i.test((custom.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
  const xfs = doc.getElementsByTagName("cellXfs")[0];
  Array.from(xfs?.getElementsByTagName("xf") ?? []).forEach((xf, i) => {
    const id = Number(xf.getAttribute("numFmtId") ?? 0);
    if (id && isDate(id)) out.add(i);
  });
  return out;
}

// ---- A small ZIP reader (central directory; stored or deflated entries) -----------------------------------------
function readZip(b: Uint8Array): Map<string, () => Promise<string>> {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new SpreadsheetError("bad_xlsx");
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const entries = new Map<string, () => Promise<string>>();
  const utf8 = new TextDecoder("utf-8");
  for (let n = 0; n < count && view.getUint32(p, true) === 0x02014b50; n++) {
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true), extraLen = view.getUint16(p + 30, true), commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = utf8.decode(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    entries.set(name, async () => {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = b.slice(start, start + size);
      if (method === 0) return utf8.decode(data);
      if (method !== 8 || typeof DecompressionStream === "undefined") throw new SpreadsheetError("bad_xlsx");
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return utf8.decode(await new Response(stream).arrayBuffer());
    });
  }
  return entries;
}
