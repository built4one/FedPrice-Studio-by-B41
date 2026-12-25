import { eligible, fit, hasProfile, type Fit } from "./fit";
import { dueAt, takesOffers, unpack, workOf, type Notice, type NoticeList, type Work } from "./notices";
import type { Profile } from "./types";

/** Different words offices use for the same work. A search for one finds the others, and the screen says so. */
const SAME: string[][] = [
  ["janitorial", "custodial", "housekeeping", "cleaning services"],
  ["help desk", "service desk", "helpdesk", "it support"],
  ["landscaping", "grounds maintenance", "groundskeeping", "mowing", "grounds keeping"],
  ["cybersecurity", "cyber security", "information security", "information assurance"],
  ["hvac", "air conditioning", "chiller", "heating and cooling"],
  ["trash", "refuse", "solid waste", "waste removal"],
  ["security guard", "guard services", "protective security", "armed guard", "security officer"],
  ["staffing", "temporary staff", "personnel services", "staff augmentation"],
  ["roofing", "roof replacement", "roof repair", "reroof"],
  ["laptop", "notebook computer", "laptops"],
  ["software development", "application development", "agile development", "devsecops"],
  ["translation", "interpreter", "interpretation services", "linguist"],
  ["pest control", "extermination", "pest management"],
  ["snow removal", "snow and ice", "snow plowing"],
  ["transcription", "court reporting"],
  ["catering", "food service", "meals", "dining facility"],
  ["moving services", "relocation services", "household goods"],
  ["program management", "project management", "pmo"],
  ["data center", "datacenter"],
  ["records management", "document management", "digitization"],
  ["elevator", "vertical transportation"],
  ["generator", "generators", "backup power"],
  ["training", "instruction", "instructor"],
];

export interface Query {
  text: string;
  naics: string[];
  state: string;
  work: Work | "";
  agency: string;
  /** now: taking offers. early: coming up or asking for input. other: special notices. */
  stage: "now" | "early" | "all";
  /** Only what the company can bid as the prime. */
  mine: boolean;
  setAside: "" | "small" | "8a" | "hubzone" | "sdvosb" | "wosb" | "open";
  /** Posted after this moment, for "new since you last looked". */
  since: string;
  sort: "best" | "due" | "new";
}
export const EMPTY_QUERY: Query = { text: "", naics: [], state: "", work: "", agency: "", stage: "now", mine: false, setAside: "", since: "", sort: "best" };

const CODES: Record<Exclude<Query["setAside"], "">, string[]> = { small: ["SBA", "SBP", "ESB"], "8a": ["8A", "8AN"], hubzone: ["HZC", "HZS"], sdvosb: ["SDVOSBC", "SDVOSBS"], wosb: ["WOSB", "WOSBSS", "EDWOSB", "EDWOSBSS"], open: ["", "NONE"] };

export function toParams(q: Query): URLSearchParams {
  const p = new URLSearchParams();
  if (q.text.trim()) p.set("q", q.text.trim());
  if (q.naics.length) p.set("naics", q.naics.join(","));
  for (const k of ["state", "work", "agency", "setAside", "since"] as const) if (q[k]) p.set(k, q[k]);
  if (q.stage !== "now") p.set("stage", q.stage);
  if (q.mine) p.set("mine", "1");
  if (q.sort !== "best") p.set("sort", q.sort);
  return p;
}
export function fromParams(p: URLSearchParams): Query {
  const one = <T extends string>(k: string, ok: readonly T[], or: T): T => (ok.includes(p.get(k) as T) ? (p.get(k) as T) : or);
  return {
    text: (p.get("q") ?? "").slice(0, 200),
    naics: (p.get("naics") ?? "").split(",").filter((c) => /^\d{2,6}$/.test(c)).slice(0, 20),
    state: /^[A-Z]{2}$/.test(p.get("state") ?? "") ? p.get("state")! : "",
    work: one("work", ["services", "supplies", "construction", "research", "lease", "unknown"] as const, "" as never) as Query["work"],
    agency: (p.get("agency") ?? "").slice(0, 160),
    stage: one("stage", ["now", "early", "all"] as const, "now"),
    mine: p.get("mine") === "1",
    setAside: one("setAside", ["small", "8a", "hubzone", "sdvosb", "wosb", "open"] as const, "" as never) as Query["setAside"],
    since: /^\d{4}-\d{2}-\d{2}/.test(p.get("since") ?? "") ? p.get("since")!.slice(0, 16) : "",
    sort: one("sort", ["best", "due", "new"] as const, "best"),
  };
}

export interface Listed extends Notice {
  work: Work;
  /** Title and number, then who is buying and where, then the first lines. Lower case with a space in front, so word starts can be matched. */
  head: string;
  buyer: string;
  lead: string;
}
export interface Index {
  asOf: string;
  version: string;
  setAsides: Record<string, string>;
  all: Listed[];
  /** Words from the full text, once they have loaded. */
  words: string[] | null;
}
const flat = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}&]+/gu, " ").trim()} `;
export function toIndex(list: NoticeList, now = Date.now()): Index {
  const all = list.rows.map(unpack).map((n): Listed => ({ ...n, work: workOf(n.psc, n.naics), head: flat(`${n.title} ${n.number} ${n.number.replace(/[^A-Za-z0-9]/g, "")}`), buyer: flat(`${n.agency} ${n.office} ${n.city}`), lead: flat(n.preview) }));
  // The list can be a few hours old, so drop what has closed since. The words are matched by position, so keep the order.
  return { asOf: list.asOf, version: list.version, setAsides: list.setAsides, all: all.map((n) => ((dueAt(n.due) ?? Infinity) < now ? { ...n, kind: "special", due: "closed" } : n)), words: null };
}
const closed = (n: Listed) => n.due === "closed";

/** What was typed, as groups. Every group has to match, and any one of a group's spellings is enough. */
export function parseText(text: string): { groups: string[][]; also: string[] } {
  const exact = [...text.matchAll(/"([^"]+)"/g)].map((m) => flat(m[1]).trim()).filter(Boolean);
  let rest = flat(text.replace(/"[^"]*"?/g, " "));
  const groups: string[][] = exact.map((e) => [e]);
  const also: string[] = [];
  for (const same of SAME) {
    const said = same.find((s) => rest.includes(` ${s} `));
    if (!said) continue;
    rest = rest.replace(` ${said} `, "  ");
    groups.push(same);
    also.push(...same.filter((s) => s !== said));
  }
  for (const w of rest.split(" ")) if (w.length > 1 && !["and", "or", "the", "for", "of", "in", "services", "service"].includes(w)) groups.push([w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w]);
  // A search for only common words still has to mean something.
  if (!groups.length) for (const w of rest.split(" ")) if (w) groups.push([w]);
  return { groups, also };
}

const starts = (text: string, g: string[]) => g.some((s) => text.includes(` ${s}`));
/** 0 when a group is missing. Words in the title count most. `soft` means something matched only in the first lines, where clause lists often start. */
function match(n: Listed, groups: string[][]): { score: number; soft: boolean } {
  let score = 0;
  let soft = false;
  for (const g of groups) {
    if (starts(n.head, g)) score += 10;
    else if (starts(n.buyer, g)) score += 5;
    else if (starts(n.lead, g)) {
      score += 4;
      soft = true;
    } else return { score: 0, soft };
  }
  return { score: score / groups.length, soft };
}
/** Whether the full text has every group. It is kept as loose words, so each word of a phrase has to be there whole: "it support" must not find "item" and "supporting". */
function mentions(n: Listed, words: string, groups: string[][]): boolean {
  const deep = ` ${words} `;
  const has = (w: string) => deep.includes(` ${w} `) || deep.includes(` ${w}s `);
  return groups.every((g) => starts(n.head, g) || starts(n.buyer, g) || starts(n.lead, g) || g.some((s) => (s.includes(" ") ? s.split(" ").every(has) : s.length > 4 ? deep.includes(` ${s}`) : has(s))));
}
const homes = new WeakMap<Listed[], Map<string, Set<string>>>();
/**
 * Industries that buy this kind of work, learned from the notices with the words in the title. Contract boilerplate names help
 * desks and cybersecurity in thousands of parts orders, so words anywhere else only count when the industry fits.
 */
function homeIndustries(all: Listed[], groups: string[][]): Set<string> {
  const cache = homes.get(all) ?? homes.set(all, new Map()).get(all)!;
  const key = JSON.stringify(groups);
  const have = cache.get(key);
  if (have) return have;
  const titled = all.filter((n) => n.naics && groups.every((g) => starts(n.head, g)));
  const from = titled.length >= 3 ? titled : all.filter((n) => n.naics && match(n, groups).score > 0);
  const count = new Map<string, number>();
  for (const n of from) count.set(n.naics.slice(0, 4), (count.get(n.naics.slice(0, 4)) ?? 0) + 1);
  const home = new Set([...count].filter(([, c]) => c >= from.length * 0.08).map(([code]) => code));
  cache.set(key, home);
  return home;
}

export interface Hit {
  n: Listed;
  fit: Fit;
}
export interface Found {
  hits: Hit[];
  /** Notices that mention the words in the text but look like other work. */
  loose: Hit[];
  /** Matches left out only because the notice doesn't say where the work is. */
  noPlace: number;
  also: string[];
}

export function search(index: Index, q: Query, profile: Profile, now = Date.now()): Found {
  const { groups, also } = parseText(q.text);
  const out: Array<Hit & { rank: number }> = [];
  const loose: typeof out = [];
  const home = groups.length ? homeIndustries(index.all, groups) : null;
  let noPlace = 0;
  const codes = q.setAside ? CODES[q.setAside] : null;
  for (let i = 0; i < index.all.length; i++) {
    const n = index.all[i];
    if (closed(n)) continue;
    if (q.stage === "now" ? !takesOffers(n.kind) : q.stage === "early" ? !(n.kind === "presolicitation" || n.kind === "sources") : false) continue;
    if (q.naics.length && !q.naics.some((c) => n.naics.startsWith(c))) continue;
    if (q.work && n.work !== q.work) continue;
    if (q.agency && n.agency !== q.agency && n.office !== q.agency) continue;
    if (codes && !codes.includes(n.setAside.toUpperCase())) continue;
    if (q.since && !(n.posted > q.since)) continue;
    let into = out;
    let text = 5;
    if (home) {
      const m = match(n, groups);
      const deep = !m.score && index.words !== null && mentions(n, index.words[i], groups);
      if (!m.score && !deep) continue;
      text = m.score || 2;
      if ((m.soft || deep) && !home.has(n.naics.slice(0, 4))) into = loose;
    }
    if (q.mine && (n.sole || eligible(profile, n).level === "stop")) continue;
    if (q.state && n.state !== q.state) {
      if (!n.state && into === out) noPlace++;
      continue;
    }
    const f = fit(profile, n, now);
    into.push({ n, fit: f, rank: text * 8 + (hasProfile(profile) ? f.score : 0) });
  }
  const due = (h: Hit) => dueAt(h.n.due) ?? Infinity;
  const order = q.sort === "due" ? (a: Hit, b: Hit) => due(a) - due(b) : q.sort === "new" ? (a: Hit, b: Hit) => (a.n.posted < b.n.posted ? 1 : a.n.posted > b.n.posted ? -1 : 0) : (a: (typeof out)[number], b: (typeof out)[number]) => b.rank - a.rank || (a.n.posted < b.n.posted ? 1 : -1);
  return { hits: out.sort(order), loose: loose.sort(order), noPlace, also };
}

/** The industries offices use for this kind of work, counted from the notices that match some words. */
export function industriesFor(index: Index, words: string, max = 6): Array<{ code: string; count: number }> {
  const { groups } = parseText(words);
  if (!groups.length) return [];
  const count = new Map<string, number>();
  for (const n of index.all) if (n.naics.length === 6 && match(n, groups).score > 0) count.set(n.naics, (count.get(n.naics) ?? 0) + 1);
  return [...count].map(([code, c]) => ({ code, count: c })).sort((a, b) => b.count - a.count).slice(0, max);
}
export const agencies = (index: Index): Array<[string, number]> => {
  const c = new Map<string, number>();
  for (const n of index.all) if (n.agency && !closed(n)) c.set(n.agency, (c.get(n.agency) ?? 0) + 1);
  return [...c].sort((a, b) => a[0].localeCompare(b[0]));
};
