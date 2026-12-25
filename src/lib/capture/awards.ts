import { tokens } from "./words";

/** One past or running contract, from USAspending.gov. */
export interface Award {
  /** USAspending's own id, used for its page and for the details. */
  id: string;
  number: string;
  company: string;
  amount: number;
  start: string;
  end: string;
  agency: string;
  office: string;
  about: string;
  naics: string;
  naicsName: string;
  state: string;
}
export interface AwardDetail {
  /** Last day if every option is used. */
  lastEnd: string | null;
  withOptions: number | null;
  offers: number | null;
  setAside: string;
  competed: string;
  pricing: string;
  solicitation: string;
}
export const awardUrl = (id: string) => `https://www.usaspending.gov/award/${encodeURIComponent(id)}`;

const PLAIN = new Set("services service support supplies supply purchase procurement contract acquisition maintenance system systems equipment repair repairs work project base new year years option renewal annual replacement replace install installation various multiple requirement united states national department office center facility building army navy air force veterans federal general management program and for the with from".split(" "));
/** The few words that make a title this title and not another. */
export function keyWords(title: string, max = 4): string[] {
  const all = [...new Set(tokens(title).filter((w) => w.length > 3 && !/^\d+$/.test(w)))];
  const rare = all.filter((w) => !PLAIN.has(w));
  return (rare.length ? rare : all).slice(0, max);
}

/** Runs of words worth looking for together: "network operations center" finds the last contract, "network" finds everything. */
export function keyPhrases(title: string, max = 12): string[] {
  const out = new Set<string>();
  // An acronym in brackets is how the office itself names the work.
  for (const [, a] of title.matchAll(/\(([A-Z][A-Z0-9&-]{3,11})\)/g)) out.add(a.toLowerCase());
  for (const part of title.replace(/\([^)]*\)/g, ",").split(/[^\p{L}\p{N}\s&'’-]+|\s[–-]\s/u)) {
    const w = tokens(part);
    for (const n of [4, 3, 2]) for (let i = 0; i + n <= w.length; i++) {
      const run = w.slice(i, i + n);
      // Ends on real words, and has at least one word that isn't in every contract.
      const real = (x: string) => x.length > 3 && !/^\d+$/.test(x);
      if (real(run[0]) && real(run[n - 1]) && run.some((x) => real(x) && !PLAIN.has(x))) out.add(run.join(" "));
    }
  }
  return [...out].slice(0, max);
}

/** How alike two pieces of work read, from 0 to 1. */
export function likeness(a: string, b: string): number {
  const [x, y] = [new Set(keyWords(a, 12)), new Set(keyWords(b, 40))];
  if (!x.size || !y.size) return 0;
  let hit = 0;
  for (const w of x) if (y.has(w) || (w.length > 5 && [...y].some((v) => v.length > 5 && v.slice(0, 5) === w.slice(0, 5)))) hit++;
  return hit / x.size;
}
