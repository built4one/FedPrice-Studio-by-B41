/**
 * Builds src/data/naics.json from the SBA size standards table in 13 CFR 121.201, as published by the eCFR.
 * Usage: tsx scripts/build-naics.ts <date, such as 2026-12-01>
 */
import { writeFileSync } from "node:fs";

const date = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw new Error("Give the date of the regulation to read, such as 2026-12-01");
const r = await fetch(`https://www.ecfr.gov/api/versioner/v1/full/${date}/title-13.xml?part=121&section=121.201`);
if (!r.ok) throw new Error(`eCFR answered ${r.status}`);
const xml = await r.text();
const clean = (s: string) => s.replace(/<SU?P?>.*?<\/SU?P?>/gi, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#xA7;/g, "§").replace(/\s+/g, " ").trim();

/** [title, receipts limit in millions of dollars, employee limit]. Codes with an exception for some kinds of work are listed apart. */
const codes: Record<string, [string, number | null, number | null]> = {};
const exceptions = new Set<string>();
for (const [, row] of xml.matchAll(/<TR>(.*?)<\/TR>/gs)) {
  const cells = [...row.matchAll(/<TD[^>]*>(.*?)<\/TD>/gs)].map((m) => clean(m[1]));
  const m = /^(\d{6})(.*)$/.exec(cells[0] ?? "");
  if (!m || cells.length < 4) continue;
  if (/exception/i.test(m[2])) {
    exceptions.add(m[1]);
    continue;
  }
  // A footnote number can follow the value: "$34.0 1" is $34.0 million with footnote 1.
  const money = /^\$?([\d,.]+)/.exec(cells[2])?.[1];
  const people = /^([\d,]+)/.exec(cells[3])?.[1];
  codes[m[1]] = [cells[1].replace(/ \d{1,2}$/, ""), money ? Number(money.replace(/,/g, "")) : null, people ? Number(people.replace(/,/g, "")) : null];
}
if (Object.keys(codes).length < 900) throw new Error("The table looks different from what this script expects");
writeFileSync(new URL("../src/data/naics.json", import.meta.url), JSON.stringify({ source: "13 CFR 121.201", asOf: date, exceptions: [...exceptions], codes }));
console.log(Object.keys(codes).length, "codes,", exceptions.size, "with exceptions,", Object.values(codes).filter((c) => !c[1] && !c[2]).length, "without a limit");
