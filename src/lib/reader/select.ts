import type { SourcePage } from "../documents/types";

const CHARS_PER_TOKEN = 3.6;
const DEFAULT_BUDGET = 110_000 * CHARS_PER_TOKEN;

const SIGNALS: Array<[RegExp, number]> = [
  [/\b(CLIN|line item|schedule of (items|supplies|prices)|price schedule|bid schedule|unit price|extended (price|amount))\b/i, 6],
  [/\b(basis (of|for) award|evaluation (factors|criteria)|lowest price|technically acceptable|best value|trade-?off|52\.212-2)\b/i, 6],
  [/\b(period of performance|option (year|period)|base (year|period)|calendar days|delivery date)\b/i, 5],
  [/\b(statement of work|performance work statement|scope of work|statement of objectives|salient characteristics)\b/i, 5],
  [/\b(magnitude|estimated (value|cost|quantity|hours)|not to exceed|ceiling|budget)\b/i, 4],
  [/\b(square (feet|foot|yards)|sq\.? ?ft|acres|gallons|labor (hours|categories)|full[- ]time equivalents?|FTEs?|frequency|per (week|month|year)|staffing)\b/i, 4],
  [/\b(incumbent|current contract(or)?|previous contract|follow-on)\b/i, 4],
  [/\b(set-aside|NAICS|size standard|solicitation number)\b/i, 3],
  [/\b(wage determination|service contract (act|labor)|davis-bacon)\b/i, 2],
];

/** Higher means more useful for pricing. Clause boilerplate scores low. */
export function pageScore(p: SourcePage): number {
  const words = Math.max(60, p.text.split(/\s+/).length);
  let s = SIGNALS.reduce((n, [re, w]) => (re.test(p.text) ? n + w : n), 0);
  const clauses = (p.text.match(/\b(52|252|552|852|752|352)\.\d{3}-\d+/g) ?? []).length;
  s -= Math.min(8, (clauses / words) * 250);
  s += Math.min(4, ((p.text.match(/\b\d[\d,.]*\b/g) ?? []).length / words) * 12);
  if (/price|bid|schedule|clin|sow|pws|statement|scope|rfq|rfp|solicit|sf.?(18|1449|1442|33)|amend|q ?& ?a|question/i.test(p.doc)) s += 4;
  if (/past performance|questionnaire|reference|antiterror|badge|security form|drawing|safety data|map|photo/i.test(p.doc)) s -= 5;
  if (/wage|wd[ _-]?\d{4}/i.test(p.doc)) s -= 2;
  return s;
}

export interface Selection {
  text: string;
  included: number;
  total: number;
  /** Pages left out because the package is longer than the reading budget. */
  skipped: Array<{ doc: string; page: string }>;
}

/** Fits the package into the reading budget, keeping the pages that matter for price and their original order. */
export function selectPages(pages: SourcePage[], budgetChars = DEFAULT_BUDGET): Selection {
  const capped = pages.map((p) => (p.text.length > 60_000 ? { ...p, text: `${p.text.slice(0, 60_000)}\n[page shortened]` } : p));
  const total = capped.reduce((n, p) => n + p.text.length, 0);
  let keep = new Set(capped.keys());
  if (total > budgetChars) {
    keep = new Set();
    let used = 0;
    const seen = new Set<string>();
    const ranked = [...capped.keys()].map((i) => ({ i, s: pageScore(capped[i]) + (capped[i].page === "1" ? 3 : 0) })).sort((a, b) => b.s - a.s || a.i - b.i);
    for (const { i } of ranked) {
      const fingerprint = capped[i].text.replace(/\W+/g, "").slice(0, 400);
      if (seen.has(fingerprint) || used + capped[i].text.length > budgetChars) continue;
      seen.add(fingerprint);
      keep.add(i);
      used += capped[i].text.length;
    }
  }
  const parts: string[] = [];
  let doc = "";
  for (const i of [...keep].sort((a, b) => a - b)) {
    const p = capped[i];
    if (p.doc !== doc) parts.push(`[[FILE ${(doc = p.doc)}]]`);
    parts.push(`[[PAGE ${p.page}]]\n${p.text}`);
  }
  return { text: parts.join("\n"), included: keep.size, total: capped.length, skipped: [...capped.keys()].filter((i) => !keep.has(i)).map((i) => ({ doc: capped[i].doc, page: capped[i].page })) };
}
