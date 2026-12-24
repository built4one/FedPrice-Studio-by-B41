import { newLabor, spreadHours } from "./engine/new-bid";
import type { Bid, LaborLine } from "./engine/types";
import { parseMoney, splitRow } from "./rates/books";

export interface ImportedRole {
  title: string;
  /** Hourly pay. Yearly salaries are divided by 2,080. */
  pay: number | null;
  people: number | null;
  hours: number[];
}

const HEAD = { title: /role|title|position|labor categor|name|\blcat\b/i, pay: /pay|wage|salary|direct rate|hourly|\brate\b/i, people: /\bfte|people|head ?count|\bqty\b|quantity|staff/i, hours: /hours|\bhrs\b/i };

/** Reads a labor table copied from Excel, with or without a header row. */
export function readLaborTable(text: string): ImportedRole[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const separator = lines.some((l) => l.includes("\t")) ? "\t" : lines.some((l) => l.includes("|")) ? "|" : ",";
  return readLaborRows(lines.map((l) => splitRow(l, separator)));
}

export function readLaborRows(all: string[][]): ImportedRole[] {
  const rows = all.filter((r) => r.some((c) => c.trim()));
  const at = rows.findIndex((r) => r.some((c) => HEAD.title.test(c)) && r.some((c) => HEAD.pay.test(c) || HEAD.people.test(c) || HEAD.hours.test(c)) && r.every((c) => parseMoney(c) === null));
  const out: ImportedRole[] = [];
  const add = (title: string, pay: number | null, people: number | null, hours: number[]) => {
    const name = title.trim();
    if (!name || /^(sub)?total|^grand total/i.test(name) || !/[a-z]/i.test(name)) return;
    out.push({ title: name.slice(0, 160), pay: pay === null || pay <= 0 ? null : Math.round((pay >= 10_000 ? pay / 2080 : pay) * 100) / 100, people: people && people > 0 ? people : null, hours: hours.some((h) => h > 0) ? hours.map((h) => Math.max(0, h)) : [] });
  };
  if (at >= 0) {
    const head = rows[at];
    const found = head.flatMap((c, i) => (HEAD.hours.test(c) && !/per hour|hourly/i.test(c) ? [i] : []));
    // A total column next to yearly columns would otherwise be read as one more year.
    const hours = found.length > 1 ? found.filter((i) => !/total/i.test(head[i])) : found;
    const people = head.findIndex((c, i) => HEAD.people.test(c) && !found.includes(i));
    const pay = head.findIndex((c, i) => HEAD.pay.test(c) && !found.includes(i) && i !== people);
    const title = head.findIndex((c, i) => HEAD.title.test(c) && ![...found, people, pay].includes(i));
    for (const r of rows.slice(at + 1)) add(r[title] ?? "", pay >= 0 ? parseMoney(r[pay] ?? "") : null, people >= 0 ? parseMoney(r[people] ?? "") : null, hours.map((i) => parseMoney(r[i] ?? "") ?? 0));
    return out;
  }
  // No header: the first words are the role. Amounts with cents or a dollar sign are pay, small whole numbers are people, large ones are hours.
  for (const r of rows) {
    const title = r.find((c) => c.trim() && parseMoney(c) === null) ?? "";
    let pay: number | null = null;
    let people: number | null = null;
    const hours: number[] = [];
    for (const c of r) {
      const n = parseMoney(c);
      if (n === null) continue;
      if (pay === null && (/\$|\.\d{2}$/.test(c.trim()) || n >= 20_000)) pay = n;
      else if (n >= 100) hours.push(n);
      else if (pay === null && n >= 12) pay = n;
      else if (people === null) people = n;
    }
    add(title, pay, people, hours);
  }
  return out;
}

export function toLabor(bid: Bid, r: ImportedRole): LaborLine {
  const working = bid.periods.filter((p) => p.kind !== "extension");
  const hours =
    r.hours.length > 1
      ? Object.fromEntries(bid.periods.map((p) => {
          const i = working.indexOf(p);
          return [p.id, i >= 0 ? Math.round(r.hours[i] ?? 0) : Math.round(((r.hours[Math.min(r.hours.length, working.length) - 1] ?? 0) * p.months) / (working.at(-1)?.months ?? 12))];
        }))
      : spreadHours(bid, r.hours[0] ?? (r.people ?? 1) * bid.terms.hoursPerYear);
  return newLabor(bid, r.title, { hours, ...(r.pay ? { pay: r.pay, payOrigin: "yours" as const } : {}) });
}
