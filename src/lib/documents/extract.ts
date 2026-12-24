import ExcelJS from "exceljs";
import { strFromU8, unzipSync } from "fflate";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { splitRow } from "../rates/books";
import type { InputFile, ReadFile, SourcePage } from "./types";

// Runs in the browser, so solicitation files never leave the user's computer. Tests run the same code in Node.

const MAX_ZIP_ENTRIES = 200;
const MAX_UNZIPPED_BYTES = 200 * 1024 * 1024;
const MIN_PAGE_CHARS = 60;

export const extension = (name: string) => name.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? "";

const tidy = (s: string) =>
  s
    .replace(/\u0000/g, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Expands ZIP uploads, including nested ones, into plain files. */
export function expandArchives(files: InputFile[]): InputFile[] {
  const out: InputFile[] = [];
  let total = 0;
  const visit = (file: InputFile, depth: number) => {
    if (extension(file.name) !== "zip") {
      out.push(file);
      return;
    }
    if (depth > 2) return;
    const entries = unzipSync(file.bytes, {
      filter: (e) => {
        if (e.name.endsWith("/") || e.name.startsWith("__MACOSX") || /(^|\/)\./.test(e.name)) return false;
        total += e.originalSize;
        if (total > MAX_UNZIPPED_BYTES) throw new Error("This ZIP is too large once unpacked. Upload the main solicitation files on their own.");
        return true;
      },
    });
    for (const [path, bytes] of Object.entries(entries)) {
      if (out.length >= MAX_ZIP_ENTRIES) break;
      visit({ name: path.split("/").pop() ?? path, bytes }, depth + 1);
    }
  };
  for (const f of files) visit(f, 0);
  return out;
}

/** Keeps table structure: rows become lines and cells are separated by " | ". */
function htmlToText(html: string): string {
  return tidy(
    html
      .replace(/<\/(td|th)>\s*(?=<(td|th))/g, " | ")
      .replace(/<br\s*\/?>/g, "\n")
      .replace(/<li[^>]*>/g, "- ")
      .replace(/<\/(p|h[1-6]|li|tr|table)>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\n* \| \n*/g, " | "),
  );
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("richText" in value) return value.richText.map((r) => r.text).join("");
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("text" in value) return String(value.text);
    return "";
  }
  return String(value);
}

/** Every row of the first sheet that has any, for importing books or a labor table. */
export async function readRows(file: InputFile): Promise<string[][]> {
  if (extension(file.name) === "csv" || extension(file.name) === "txt") {
    const text = new TextDecoder().decode(file.bytes).replace(/^\ufeff/, "");
    const separator = (text.match(/\t/g) ?? []).length > (text.match(/,/g) ?? []).length ? "\t" : ",";
    return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => splitRow(l, separator));
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file.bytes.slice().buffer as ArrayBuffer);
  for (const sheet of wb.worksheets) {
    const rows: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      for (let c = 1; c <= Math.min(row.cellCount, 60); c++) cells.push(tidy(cellText(row.getCell(c).value)));
      if (cells.some(Boolean)) rows.push(cells);
    });
    if (rows.length > 1) return rows;
  }
  return [];
}

async function readWorkbook(file: InputFile): Promise<SourcePage[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file.bytes.slice().buffer as ArrayBuffer);
  const pages: SourcePage[] = [];
  wb.eachSheet((sheet) => {
    const lines: string[] = [];
    sheet.eachRow({ includeEmpty: false }, (row, n) => {
      if (lines.length >= 1500) return;
      const cells: string[] = [];
      row.eachCell({ includeEmpty: false }, (cell) => {
        if (cell.isMerged && cell.master.address !== cell.address) return;
        const t = tidy(cellText(cell.value));
        if (t) cells.push(t);
      });
      if (cells.length) lines.push(`${n}: ${cells.join(" | ")}`);
    });
    if (lines.length) pages.push({ doc: file.name, page: sheet.name, text: lines.join("\n") });
  });
  return pages;
}

function readSlides(file: InputFile): SourcePage[] {
  const entries = unzipSync(file.bytes, { filter: (e) => /^ppt\/slides\/slide\d+\.xml$/.test(e.name) });
  return Object.entries(entries)
    .map(([name, bytes]) => ({
      doc: file.name,
      page: name.match(/\d+/)![0],
      text: tidy([...strFromU8(bytes).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join("\n")),
    }))
    .sort((a, b) => Number(a.page) - Number(b.page));
}

async function readPdf(file: InputFile): Promise<ReadFile> {
  const pdf = await getDocumentProxy(file.bytes.slice(), { verbosity: 0 });
  try {
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = text.map((t, i) => ({ doc: file.name, page: String(i + 1), text: tidy(t) }));
    const scannedPages = pages.filter((p) => p.text.length < MIN_PAGE_CHARS).map((p) => Number(p.page));
    const mostlyScanned = scannedPages.length > pages.length * 0.5;
    return { name: file.name, status: mostlyScanned ? "scanned" : "read", pages: pages.filter((p) => p.text), scannedPages, note: scannedPages.length ? `${mostlyScanned ? "This looks like a scan" : `${scannedPages.length === 1 ? "Page" : "Pages"} ${scannedPages.slice(0, 8).join(", ")}${scannedPages.length > 8 ? " and more" : ""} ${scannedPages.length === 1 ? "is a picture or has" : "are pictures or have"} almost no text`}. Run text recognition (OCR) on it in your PDF reader, or check ${mostlyScanned ? "it" : "those pages"} yourself.` : undefined };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export async function readFile(file: InputFile): Promise<ReadFile> {
  const base = { name: file.name, scannedPages: [] as number[] };
  const single = (text: string): ReadFile => {
    const t = tidy(text);
    return t ? { ...base, status: "read", pages: [{ doc: file.name, page: "1", text: t }] } : { ...base, status: "unreadable", pages: [], note: "No text found in this file." };
  };
  try {
    switch (extension(file.name)) {
      case "pdf":
        return await readPdf(file);
      case "docx":
        return single(htmlToText((await mammoth.convertToHtml(typeof window === "undefined" ? { buffer: Buffer.from(file.bytes) } : { arrayBuffer: file.bytes.slice().buffer as ArrayBuffer }, { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) })).value));
      case "doc":
        return { ...base, status: "unreadable", pages: [], note: "This is the old Word format. Open it, save it as .docx or PDF, and add it again." };
      case "xlsx":
      case "xlsm":
        return { ...base, status: "read", pages: await readWorkbook(file) };
      case "pptx":
        return { ...base, status: "read", pages: readSlides(file) };
      case "txt":
      case "csv":
      case "md":
        return single(new TextDecoder().decode(file.bytes));
      case "htm":
      case "html":
        return single(htmlToText(new TextDecoder().decode(file.bytes)));
      default:
        return { ...base, status: "unreadable", pages: [], note: extension(file.name) === "xls" ? "This is the old Excel format. Save it as .xlsx and add it again." : "This file type is not supported. Use PDF, Word, Excel, PowerPoint, text or ZIP." };
    }
  } catch (e) {
    const locked = e instanceof Error && e.name === "PasswordException";
    return { ...base, status: "unreadable", pages: [], note: locked ? "This file is password protected." : "This file could not be opened. It may be damaged." };
  }
}
