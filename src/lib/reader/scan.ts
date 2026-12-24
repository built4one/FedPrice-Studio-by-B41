import type { SourcePage } from "../documents/types";
import type { Bid, ClauseHit, Clin, Period, Quote, Requirement } from "../engine/types";
import { CLAUSES } from "../reference/clauses";

/** Facts found by plain pattern matching. It needs no AI, costs nothing and gives the same answer every time. */
export interface Found<T> {
  value: T;
  source: Quote;
}
export interface Scan {
  solicitation: Found<string> | null;
  title: Found<string> | null;
  agency: Found<string> | null;
  dueDate: Found<string> | null;
  startDate: Found<string> | null;
  naics: Found<string> | null;
  state: Found<string> | null;
  setAside: Found<Bid["basics"]["setAside"]> | null;
  evaluation: Found<Bid["basics"]["evaluation"]> | null;
  type: Found<"ffp" | "tm" | "cost"> | null;
  periods: Found<Period[]> | null;
  clins: Array<Found<{ number: string; title: string; type: Clin["type"] | null }>>;
  clauses: ClauseHit[];
  requirements: Array<Found<string>>;
  /** Labor categories with the hours the Government gave, by period in order. */
  hours: Array<Found<{ title: string; hours: number[]; amended: boolean }>>;
  /** Positions the contractor is told to provide. people is null when it says part time. */
  staff: Array<Found<{ title: string; people: number | null; fullTime: boolean; onSite: boolean }>>;
  /** Amounts every offeror has to use. */
  plugs: Array<Found<{ kind: "travel" | "material" | "other"; title: string; amount: number; baseOnly: boolean }>>;
  /** Sentences in amendments that change something. */
  changes: Array<Found<string>>;
  wageDetermination: Found<string> | null;
}

/** The sentence or line around a match, trimmed for display. */
function around(p: SourcePage, at: number, length: number): Quote {
  const t = p.text;
  let from = at;
  while (from > 0 && at - from < 160 && t[from - 1] !== "\n" && !(/[.;]/.test(t[from - 1]) && /\s/.test(t[from] ?? ""))) from--;
  let to = at + length;
  while (to < t.length && to - at < 320 && t[to] !== "\n" && !(/[.;]/.test(t[to]) && /\s|$/.test(t[to + 1] ?? " "))) to++;
  return { doc: p.doc, page: p.page, quote: t.slice(from, to + (/[.;]/.test(t[to] ?? "") ? 1 : 0)).trim(), verified: true };
}

function first(pages: SourcePage[], patterns: RegExp[]): { m: RegExpExecArray; source: Quote } | null {
  for (const re of patterns) for (const p of pages) {
    const m = re.exec(p.text);
    if (m) return { m, source: around(p, m.index, m[0].length) };
  }
  return null;
}
const pick = <T>(hit: ReturnType<typeof first>, value: (m: RegExpExecArray) => T | null): Found<T> | null => {
  if (!hit) return null;
  const v = value(hit.m);
  return v === null || v === "" ? null : { value: v, source: hit.source };
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DATE = String.raw`(?:(?:${MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join("|")})\.? \d{1,2},? \d{4}|\d{1,2} (?:${MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join("|")}) \d{4}|\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})`;
export function toDate(raw: string): string | null {
  const iso = (y: number, m: number, d: number) => {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y > 2000 && y < 2100 ? t.toISOString().slice(0, 10) : null;
  };
  const s = raw.toLowerCase().replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return iso(+m[3], +m[1], +m[2]);
  const month = (w: string) => MONTHS.findIndex((x) => x.startsWith(w.slice(0, 3))) + 1;
  m = /^([a-z]+) (\d{1,2}) (\d{4})$/.exec(s);
  if (m) return iso(+m[3], month(m[1]), +m[2]);
  m = /^(\d{1,2}) ([a-z]+) (\d{4})$/.exec(s);
  return m ? iso(+m[3], month(m[2]), +m[1]) : null;
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const count = (s: string | undefined) => (s ? (NUMBER_WORDS[s.toLowerCase()] ?? (Number.isFinite(Number(s)) ? Number(s) : null)) : null);
const COUNT = `(${Object.keys(NUMBER_WORDS).join("|")}|\\d{1,2})`;

function readPeriods(pages: SourcePage[]): Found<Period[]> | null {
  const n = String.raw`(?:\s*\(\d{1,2}\))?`;
  const base = first(pages, [
    new RegExp(`${COUNT}${n}[- ]?(month|year)s?[- ]?(?:long )?base(?: period| year)?`, "i"),
    new RegExp(`base (?:period|year)(?: of performance)?(?: of| is|:)?\\s*${COUNT}${n}[- ]?(month|year)`, "i"),
    /\b(one)[- ]?(year) (?:contract|period)? ?with/i,
    /base (year)/i,
  ]);
  const options = first(pages, [new RegExp(`${COUNT}${n},?\\s*${COUNT}${n}[- ](month|year)s?[- ]?option`, "i"), new RegExp(`${COUNT}${n}\\s*(?:additional )?(?:one[- ]year )?option(?:al)? (?:year|period)`, "i")]);
  if (!base && !options) return null;
  const baseUnit = base?.m[2]?.toLowerCase();
  const baseCount = base ? (count(base.m[1]) ?? 1) : 1;
  const baseMonths = base && baseUnit === "month" ? baseCount : 12 * baseCount;
  let optionCount = 0;
  let optionMonths = 12;
  if (options) {
    optionCount = count(options.m[1]) ?? 0;
    if (options.m[3]) optionMonths = (count(options.m[2]) ?? 1) * (options.m[3].toLowerCase() === "year" ? 12 : 1);
  }
  if (optionCount > 12 || baseMonths > 120 || baseMonths <= 0) return null;
  const year = baseMonths === 12 && optionMonths === 12;
  const value: Period[] = [
    { id: "p0", name: year ? "Base year" : "Base period", kind: "base", months: baseMonths },
    ...Array.from({ length: optionCount }, (_, i): Period => ({ id: `p${i + 1}`, name: year ? `Option year ${i + 1}` : `Option ${i + 1}`, kind: "option", months: optionMonths })),
  ];
  const extension = first(pages, [/52\.217-8\b/]);
  if (extension) value.push({ id: "px", name: "Six-month extension", kind: "extension", months: 6 });
  return { value, source: (options ?? base)!.source };
}

const STATES: Record<string, string> = { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC", "Washington, DC": "DC", "Washington, D.C.": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", "West Virginia": "WV", Virginia: "VA", Washington: "WA", Wisconsin: "WI", Wyoming: "WY" };
export const STATE_CODES = [...new Set(Object.values(STATES))].sort();

function readState(pages: SourcePage[]): Found<string> | null {
  const hit = first(pages, [/place of performance[\s\S]{0,260}/i, /work (?:will|shall) be performed (?:at|in)[\s\S]{0,200}/i]);
  if (!hit) return null;
  const t = hit.m[0];
  // Longest names first, so "West Virginia" is not read as "Virginia".
  for (const name of Object.keys(STATES).sort((a, b) => b.length - a.length)) if (t.includes(name)) return { value: STATES[name], source: hit.source };
  const code = /,\s*([A-Z]{2})\b(?:\s+\d{5})?/.exec(t);
  return code && STATE_CODES.includes(code[1]) ? { value: code[1], source: hit.source } : null;
}

const PRICE_WORDS = /\b(pric(?:e|es|ing)|rates?|cost (?:volume|proposal|breakdown|element)|labor categor|basis of estimate|escalation|spreadsheet|excel|indirect|subcontractor|travel|fee)\b/i;
const DUTY = /\b(shall|must|will need to|is required to|are required to)\b/i;

function readRequirements(pages: SourcePage[]): Array<Found<string>> {
  const out: Array<Found<string>> = [];
  const seen = new Set<string>();
  // Pricing instructions sit in Section L, or in FAR 52.212-1 addenda and quote instructions on smaller buys.
  const inside = pages.filter((p) => /section l\b|instructions? to (offerors|quoters|bidders|vendors)|price (volume|proposal|quote|submission)|cost volume|52\.212-1\b/i.test(p.text));
  for (const p of inside) {
    for (const raw of p.text.split(/\n+|(?<=[a-z)][.;])\s+(?=[A-Z(])/)) {
      const s = raw.replace(/^[\s•*\-–]*(?:[A-Z]{0,2}\.?\d+(?:\.\d+)*\.?|\([a-z0-9]{1,3}\))\s+/, "").trim();
      if (s.length < 25 || s.length > 420 || !DUTY.test(s) || !PRICE_WORDS.test(s) || /contractor shall/i.test(s)) continue;
      const key = s.toLowerCase().replace(/[^a-z]/g, "").slice(0, 80);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ value: s, source: { doc: p.doc, page: p.page, quote: raw.trim().slice(0, 1200), verified: true } });
      if (out.length >= 25) return out;
    }
  }
  return out;
}

const amendmentNumber = (p: SourcePage) => Number(/amend(?:ment)?[\s_#-]*(?:no\.?\s*|number\s*)?0*(\d{1,3})/i.exec(`${p.doc} ${p.text.slice(0, 200)}`)?.[1] ?? 0);

function readClins(pages: SourcePage[]): Scan["clins"] {
  const out: Scan["clins"] = [];
  const typeOf = (row: string): Clin["type"] | null =>
    /cost[- ]reimburs|not[- ]to[- ]exceed|\bNTE\b/i.test(row) ? (/travel|material|odc|other direct/i.test(row) ? "passthrough" : "cost") : /cost[- ]plus|CPFF/i.test(row) ? "cost" : /firm[- ]fixed|\bFFP\b/i.test(row) ? "ffp" : /time[- ]and[- ]material|labor[- ]hour|T&M/i.test(row) ? "tm" : null;
  for (const p of pages) {
    for (const m of p.text.matchAll(/^(?:\d+: )?\s*(?:(?:CLIN|Item(?: No\.?)?)\s*[:#]?\s*)?(\d{4}[A-Z]{0,2})(\s*\|\s*|[\s:.–-]+)([A-Za-z].{3,200})$/gim)) {
      // Bare numbers only count inside a table, so years and paragraph numbers are not read as line items.
      if (!m[2].includes("|") && !/CLIN|Item/i.test(m[0])) continue;
      const title = m[3].split(/\s*\|\s*|, (?:firm|time|cost|labor)/i)[0].trim().slice(0, 160);
      // 1001, 2001 and so on usually repeat line item 0001 for each option year. Periods already cover that.
      if (title.length < 4 || out.length >= 40 || out.some((c) => c.value.number === m[1] || (c.value.title.toLowerCase() === title.toLowerCase() && c.value.number.slice(1) === m[1].slice(1)))) continue;
      out.push({ value: { number: m[1], title, type: typeOf(m[0]) }, source: around(p, m.index, m[0].length) });
    }
  }
  return out;
}

/** Reads tables with a labor category column and one or more hours columns, the usual shape of a pricing template. */
function readHours(pages: SourcePage[]): Scan["hours"] {
  const out: Scan["hours"] = [];
  for (const p of pages) {
    let columns: number[] | null = null;
    let nameAt = 0;
    for (const line of p.text.split("\n")) {
      const cells = line.replace(/^\d+: /, "").split(/\s*\|\s*/).map((c) => c.trim());
      if (cells.length < 2) {
        if (line.trim()) columns = null;
        continue;
      }
      const name = cells.findIndex((c) => /labor categor|^position|job title|^role\b|^title$/i.test(c));
      if (name >= 0) {
        const hours = cells.flatMap((c, i) => (/hours|\bhrs\b/i.test(c) && !/rate|per hour|hourly/i.test(c) ? [i] : []));
        columns = hours.length ? hours : null;
        nameAt = name;
        continue;
      }
      if (!columns || /^total/i.test(cells[nameAt] ?? "")) continue;
      const hours = columns.map((i) => Number((cells[i] ?? "").replace(/,/g, "")));
      const title = cells[nameAt] ?? "";
      if (title.length < 3 || !/[a-z]/i.test(title) || !hours.some((h) => h > 0) || hours.some((h) => !Number.isFinite(h) || h > 5_000_000)) continue;
      if (!out.some((x) => x.value.title.toLowerCase() === title.toLowerCase()) && out.length < 120) out.push({ value: { title: title.slice(0, 160), hours, amended: false }, source: { doc: p.doc, page: p.page, quote: line.replace(/^\d+: /, "").trim().slice(0, 600), verified: true } });
    }
  }
  return out;
}

function readPlugs(pages: SourcePage[]): Scan["plugs"] {
  const out: Scan["plugs"] = [];
  for (const p of pages) {
    for (const m of p.text.matchAll(/\b(plug(?:ged)?(?:[- ](?:number|amount|figure|value))?|(?:shall|must|should) (?:use|include|propose|enter)(?: (?:a|an|the))?[^.\n$]{0,60}?(?:travel|material|odc|other direct cost)[^.\n$]{0,40}?)[^.\n$]{0,30}\$\s?([\d,]+(?:\.\d{2})?)/gi)) {
      const source = around(p, m.index, m[0].length);
      const amount = Number(m[2].replace(/,/g, ""));
      const kind = /travel/i.test(source.quote) ? "travel" : /material/i.test(source.quote) ? "material" : "other";
      if (!(amount > 0) || out.some((x) => x.value.amount === amount && x.value.kind === kind)) continue;
      out.push({ value: { kind, title: kind === "travel" ? "Travel, amount set by the Government" : kind === "material" ? "Materials, amount set by the Government" : "Other costs, amount set by the Government", amount, baseOnly: /base (period|year)/i.test(source.quote) && !/each|every|all periods|per (year|period)|annual/i.test(source.quote) }, source });
    }
  }
  return out;
}

function readChanges(pages: SourcePage[]): Array<Found<string>> {
  const out: Array<Found<string>> = [];
  for (const p of pages) {
    if (!amendmentNumber(p)) continue;
    for (const raw of p.text.split(/\n+|(?<=[a-z)0-9][.;])\s+(?=[A-Z(])/)) {
      const s = raw.trim();
      if (s.length < 20 || s.length > 500 || !/\b(revis|chang|extend|delet|replac|add(?:s|ed)\b|remov|increas|decreas|correct)/i.test(s) || /remain(s)? unchanged/i.test(s)) continue;
      if (out.length < 25) out.push({ value: s, source: { doc: p.doc, page: p.page, quote: s, verified: true } });
    }
  }
  return out;
}

/** Applies amendments such as "Tier 1 Analyst base period hours are revised from 19,200 to 17,280". */
function amendHours(hours: Scan["hours"], changes: Scan["changes"]): Scan["hours"] {
  // The newest amendment comes first in the list, so apply from the end.
  return [...changes].reverse().reduce((rows, change) => {
    const m = /\bhours?\b[^.]*?\bfrom ([\d,]+)(?: hours)? to ([\d,]+)/i.exec(change.value);
    if (!m) return rows;
    const [from, to] = [m[1], m[2]].map((x) => Number(x.replace(/,/g, "")));
    const option = /option (?:period|year) (\d{1,2})/i.exec(change.value);
    const at = /base (period|year)/i.test(change.value) ? 0 : option ? Number(option[1]) : null;
    // The longest matching title wins, so "Analyst" never captures a change meant for "Senior Analyst".
    const hit = rows.filter((r) => change.value.toLowerCase().includes(r.value.title.toLowerCase())).sort((a, b) => b.value.title.length - a.value.title.length)[0];
    if (!hit) return rows;
    return rows.map((r) => (r === hit ? { value: { ...r.value, amended: true, hours: r.value.hours.map((h, i) => (h === from && (at === null || at === i) ? to : h)) }, source: change.source } : r));
  }, hours);
}

/** PDFs break sentences at the page edge. A line that starts in lower case continues the one before it. */
const unwrap = (text: string) => text.replace(/([^\n.;:|])\n(?=[a-z(][^|\n]*(?:\n|$))(?!\([a-z0-9]{1,3}\))/g, "$1 ");

const COUNTS = ["a", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const JOB = /(?:manager|engineer|analyst|administrator|technician|specialist|developer|architect|lead|leader|supervisor|coordinator|officer|assistant|clerk|trainer|instructor|writer|editor|designer|scientist|consultant|accountant|auditor|nurse|guard|driver|mechanic|electrician|plumber|custodian|janitor|cleaner|receptionist|secretary|dispatcher|operator|worker|programmer|tester|planner|scheduler|buyer|inspector|expert|representative|estimator)$/i;
const STAFF = new RegExp(String.raw`\b(?:contractor|offeror|vendor|quoter|awardee|service provider) (?:shall|must|will) (?:provide|furnish|supply|assign|employ|designate|staff)(?: at least| a minimum of| no fewer than)? (an?|${COUNTS.slice(1).join("|")}|\d{1,3})(?: \(\d{1,3}\))? ([^.;:\n]{4,120})`, "gi");
const QUALIFIER = /^(?:full[- ]?time|part[- ]?time|on[- ]?site|off[- ]?site|remote|dedicated|qualified|experienced|certified|competent|single|key|primary|permanent|,|and|\(1\))\s*,?\s*/i;

/** Only plain statements such as "the contractor shall provide two full-time network engineers". Anything less clear is left to a person. */
function readStaff(pages: SourcePage[]): Scan["staff"] {
  const out: Scan["staff"] = [];
  for (const p of pages) for (const m of p.text.matchAll(STAFF)) {
    let rest = m[2];
    let words = "";
    for (let q = QUALIFIER.exec(rest); q; q = QUALIFIER.exec(rest)) {
      words += q[0];
      rest = rest.slice(q[0].length);
    }
    const title = rest.split(/,| (?:who|that|to|for|with|at|in|from|during|on|and|or|as|per|responsible|\()\b/i)[0].trim().replace(/s$/i, "");
    if (!JOB.test(title) || title.split(" ").length > 6 || out.some((x) => x.value.title.toLowerCase() === title.toLowerCase())) continue;
    const n = /^\d/.test(m[1]) ? Number(m[1]) : Math.max(1, COUNTS.indexOf(m[1].toLowerCase()));
    const partTime = /part[- ]?time/i.test(words);
    out.push({ value: { title: title[0].toUpperCase() + title.slice(1), people: partTime ? null : n, fullTime: /full[- ]?time/i.test(m[0]), onSite: /on[- ]?site/i.test(m[0]) }, source: around(p, m.index, m[0].length) });
  }
  return out.slice(0, 40);
}

export function scan(raw: SourcePage[]): Scan {
  const files = raw.map((p) => ({ ...p, text: unwrap(p.text) }));
  // Amendments override what came before them, so the latest one is read first.
  const pages = [...files.keys()].sort((a, b) => amendmentNumber(files[b]) - amendmentNumber(files[a]) || a - b).map((i) => files[i]);
  const clauses: ClauseHit[] = [];
  for (const c of CLAUSES) {
    const hit = first(pages, [c.match]);
    if (hit) clauses.push({ key: c.key, source: hit.source });
  }
  const setAside = first(pages, [/service[- ]disabled veteran[- ]owned[^.\n]{0,60}set[- ]?aside|SDVOSB set[- ]?aside/i, /\b8\(a\)[^.\n]{0,60}(?:set[- ]?aside|competitive|sole)/i, /HUBZone[^.\n]{0,60}set[- ]?aside/i, /(?:women[- ]owned|WOSB|EDWOSB)[^.\n]{0,60}set[- ]?aside/i, /(?:total |100 ?% ?(?:total )?)?small business set[- ]?aside|set[- ]?aside (?:100 ?(?:%|percent) |totally |exclusively )*for small business/i, /full and open competition|unrestricted/i]);
  const changes = readChanges(pages);
  return {
    solicitation: pick(first(pages, [/solicitation (?:number|no\.?|#)[:\s]*([A-Z0-9][A-Z0-9-]{6,24})/i, /\b(?:RFP|RFQ|IFB)(?: (?:number|no\.?|#))?[:\s]+([A-Z0-9][A-Z0-9-]{7,24}\d)/i, /\b([A-Z0-9]{6}-?\d{2}-?[QRB]-?[A-Z0-9]{4})\b/]), (m) => m[1].toUpperCase()),
    title: pick(first(pages, [/^\s*(?:project |solicitation |requirement )?title[:\s]+(.{6,160})$/im, /^\s*subject[:\s]+(.{6,160})$/im]), (m) => m[1].trim()),
    agency: pick(first(pages, [/^\s*(?:issued by|agency|contracting office)[:\s]+(.{4,140})$/im]), (m) => m[1].split(/\.\s/)[0].trim()),
    dueDate: pick(first(pages, [new RegExp(`(?:offers?|quotes?|quotations?|proposals?|bids?|responses?)[^.\\n]{0,60}?(?:due|received|submitted|no later than|closing)[^\\n]{0,60}?(${DATE})`, "i"), new RegExp(`(?:due date|closing date|response date|date offers due)[^\\n]{0,60}?(${DATE})`, "i")]), (m) => toDate(m[1])),
    startDate: pick(first(pages, [new RegExp(`(?:start|begin|commence)[^.\\n]{0,40}?(${DATE})`, "i"), new RegExp(`(?:base (?:period|year)|period of performance)[^\\n]{0,30}?(${DATE})`, "i")]), (m) => toDate(m[1])),
    naics: pick(first(pages, [/NAICS[^\n]{0,40}?\b(\d{6})\b/i]), (m) => m[1]),
    state: readState(pages),
    setAside: pick(setAside, (m) => (/veteran|sdvosb/i.test(m[0]) ? "sdvosb" : /8\(a\)/i.test(m[0]) ? "8a" : /hubzone/i.test(m[0]) ? "hubzone" : /wom[ea]n|wosb/i.test(m[0]) ? "wosb" : /small/i.test(m[0]) ? "small" : "none")),
    evaluation: pick(first(pages, [/lowest[- ]price(?:d)?,? technically[- ]acceptable|\bLPTA\b/i, /trade[- ]?off|best value/i, /price (?:alone|only) will be evaluated|sealed bid/i]), (m) => (/lowest|lpta/i.test(m[0]) ? "lowest_price" : /trade|best/i.test(m[0]) ? "tradeoff" : "price_only")),
    type: pick(first(pages, [/(?:award|contract type|type of contract|contemplates|anticipates)[^.\n]{0,80}?(firm[- ]fixed[- ]price|time[- ]and[- ]materials|labor[- ]hour|cost[- ](?:plus|reimbursement))/i, /(firm[- ]fixed[- ]price|time[- ]and[- ]materials|labor[- ]hour|cost[- ]plus[- ]fixed[- ]fee|cost[- ]reimbursement)/i]), (m) => (/firm/i.test(m[1]) ? "ffp" : /cost/i.test(m[1]) ? "cost" : "tm")),
    periods: readPeriods(pages),
    clins: readClins(pages),
    clauses,
    requirements: readRequirements(pages),
    hours: amendHours(readHours(pages), changes),
    staff: readStaff(pages),
    plugs: readPlugs(pages),
    changes,
    wageDetermination: pick(first(pages, [/wage determination[^\n]{0,40}?\b((?:19|20)\d{2}-\d{4})\b/i, /\bWD[ #:]*((?:19|20)\d{2}-\d{4})\b/]), (m) => m[1]),
  };
}

export const toRequirement = (r: Found<string>, i: number): Requirement => ({ id: `q${i}`, text: r.value.slice(0, 600), status: "open", source: r.source });
