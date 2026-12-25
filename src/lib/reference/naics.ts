import data from "@/data/naics.json";

const CODES = data.codes as unknown as Record<string, [string, number | null, number | null]>;
const EXCEPTIONS = new Set(data.exceptions);
export const SIZE_SOURCE = data.source;

export interface Industry {
  code: string;
  name: string;
  /** Most a company can take in a year, on average, and still be small. In dollars. */
  receipts: number | null;
  /** Most people a company can have and still be small. */
  employees: number | null;
  /** Some work under this code has its own limit, so the notice has to be checked. */
  exception: boolean;
}
export function industry(code: string): Industry | null {
  const c = CODES[code];
  return c ? { code, name: c[0], receipts: c[1] === null ? null : Math.round(c[1] * 1e6), employees: c[2], exception: EXCEPTIONS.has(code) } : null;
}
export const sizeLimit = (i: Industry): string => (i.receipts !== null ? `$${(i.receipts / 1e6).toLocaleString("en-US")} million a year` : `${i.employees!.toLocaleString("en-US")} employees`);

/** Industry codes whose number or name matches what someone typed. */
export function findIndustries(q: string, max = 8): Industry[] {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const digits = /^\d+$/.test(t);
  const words = t.split(/\s+/);
  const out: Industry[] = [];
  for (const [code, [name]] of Object.entries(CODES)) {
    if (digits ? code.startsWith(t) : words.every((w) => name.toLowerCase().includes(w))) out.push(industry(code)!);
    if (out.length === max) break;
  }
  return out;
}
