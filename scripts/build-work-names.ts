/**
 * Builds src/data/work-names.json from the Census Bureau's NAICS index, about 20,000 plain names of kinds of work.
 * Download https://www.census.gov/naics/2022NAICS/2022_NAICS_Index_File.xlsx, then: tsx scripts/build-work-names.ts <that file>
 */
import { writeFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { isEmptyWord, single } from "../src/lib/capture/site";
import { industry } from "../src/lib/reference/naics";

const file = process.argv[2];
if (!file) throw new Error("Give the path of the Census index file");
const book = new ExcelJS.Workbook();
await book.xlsx.readFile(file);
const TAIL = /\s+(?:manufacturing|contractors?|contracting|services?|merchant wholesalers|wholesalers|offices|private practices|consultants?|consulting|consulting services|agencies|bureaus|firms|companies|shops|mills|foundries|operators?|providers?|made from purchased .*|except .*)$/;
const names = new Map<string, Set<string>>();
book.worksheets[0].eachRow((row, i) => {
  const [code, text] = [String((row.values as unknown[])[1] ?? ""), String((row.values as unknown[])[2] ?? "")];
  // Farming, stores, banks, rentals of homes, and government itself are not work a contractor's site would sell to an agency.
  if (i === 1 || !industry(code) || /^(?:11[1-4]|21|44|45|52|55|92|813|814|531|61[01]1|3111|3114|3132|713|712|711)/.test(code) || /except|\(/.test(text)) return;
  // "Bearings, ball, manufacturing" is ball bearings.
  const parts = text.toLowerCase().split(/,\s*/);
  if (parts.length > 3) return;
  const last = parts.at(-1)!;
  const tail = parts.length > 1 && /^(?:manufacturing|merchant wholesalers|contractors?|services)$/.test(last) ? parts.pop()! : "";
  let name = `${parts.slice(1).join(" ")} ${parts[0]} ${tail}`.replace(/[^a-z0-9& ]+/g, " ").replace(/\s+/g, " ").trim();
  for (let before = ""; before !== name; ) {
    before = name;
    name = name.replace(TAIL, "");
  }
  const words = name.split(" ");
  if (words.length > 4 || name.length < 5 || words.every(isEmptyWord)) return;
  const key = words.map((w, k) => (k === words.length - 1 ? single(w) : w)).join(" ");
  names.set(key, (names.get(key) ?? new Set()).add(code));
});
// A name filed under many industries doesn't say which one.
const out = Object.fromEntries([...names].filter(([, codes]) => codes.size <= 3).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, codes]) => [k, [...codes].join(" ")]));
writeFileSync("src/data/work-names.json", `${JSON.stringify({ source: "2022 NAICS Index, U.S. Census Bureau", names: out })}\n`);
console.log(Object.keys(out).length, "names");
