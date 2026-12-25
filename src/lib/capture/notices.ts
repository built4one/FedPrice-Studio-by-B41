import type { Bid } from "../engine/types";

/** What stage a notice is at. "solicitation" and "combined" take offers now, the others come before or beside one. */
export type NoticeKind = "solicitation" | "combined" | "presolicitation" | "sources" | "special";
export const KINDS: Record<NoticeKind, { name: string; plain: string }> = {
  solicitation: { name: "Solicitation", plain: "Taking offers now" },
  combined: { name: "Solicitation", plain: "Taking offers now" },
  presolicitation: { name: "Presolicitation", plain: "Coming soon. The solicitation isn't out yet" },
  sources: { name: "Sources sought", plain: "Market research. Answer to help shape it, with no price needed" },
  special: { name: "Special notice", plain: "Information, such as an industry day or a plan to buy" },
};
const KIND_BY_TYPE: Record<string, NoticeKind> = { Solicitation: "solicitation", "Combined Synopsis/Solicitation": "combined", Presolicitation: "presolicitation", "Sources Sought": "sources", "Special Notice": "special" };
export const kindOf = (type: string): NoticeKind | null => KIND_BY_TYPE[type] ?? null;
export const takesOffers = (k: NoticeKind | null) => k === "solicitation" || k === "combined";

export type Work = "services" | "supplies" | "construction" | "research" | "lease" | "unknown";
export const WORK: Record<Work, string> = { services: "Services", supplies: "Products", construction: "Construction", research: "Research", lease: "Property leases", unknown: "Not stated" };

/** Kind of work from the product or service code: digits are products, letters are services. Falls back to the industry code. */
export function workOf(psc: string, naics: string): Work {
  const c = psc.trim().toUpperCase();
  if (/^\d/.test(c)) return "supplies";
  if (/^A/.test(c)) return "research";
  if (/^[YZ]/.test(c)) return "construction";
  if (/^X/.test(c)) return "lease";
  if (/^[B-W]/.test(c)) return "services";
  if (/^23/.test(naics)) return "construction";
  if (/^(3[1-3]|42)/.test(naics)) return "supplies";
  if (/^5417/.test(naics)) return "research";
  if (/^531[12]/.test(naics)) return "lease";
  return naics ? "services" : "unknown";
}
export const bidWork = (w: Work): Bid["basics"]["work"] => (w === "supplies" || w === "construction" || w === "research" ? w : "services");

/** One open notice, as listed. The full text is fetched when someone opens it. */
export interface Notice {
  id: string;
  title: string;
  number: string;
  agency: string;
  office: string;
  /** When SAM.gov posted this version, as YYYY-MM-DDTHH:MM. */
  posted: string;
  kind: NoticeKind;
  setAside: string;
  /** Date, or date and time with the office's UTC offset. Empty when the notice gives none. */
  due: string;
  naics: string;
  psc: string;
  city: string;
  state: string;
  preview: string;
  /** The text reads like a plan to buy from one named company. */
  sole: boolean;
  /** Earlier versions of the same solicitation in the file. */
  updates: number;
  /** Where the full row is in SAM.gov's file. */
  at: number;
  size: number;
}

/** The list as it travels: one array per notice, in the order below. It compresses to about a tenth of the text. */
export interface NoticeList {
  /** When SAM.gov published the file. */
  asOf: string;
  version: string;
  /** Names for set-aside codes, as SAM.gov writes them. */
  setAsides: Record<string, string>;
  rows: Row[];
}
type Row = [string, string, string, string, string, string, NoticeKind, string, string, string, string, string, string, string, 0 | 1, number, number, number];
export const pack = (n: Notice): Row => [n.id, n.title, n.number, n.agency, n.office, n.posted, n.kind, n.setAside, n.due, n.naics, n.psc, n.city, n.state, n.preview, n.sole ? 1 : 0, n.updates, n.at, n.size];
export const unpack = (r: Row): Notice => ({ id: r[0], title: r[1], number: r[2], agency: r[3], office: r[4], posted: r[5], kind: r[6], setAside: r[7], due: r[8], naics: r[9], psc: r[10], city: r[11], state: r[12], preview: r[13], sole: r[14] === 1, updates: r[15], at: r[16], size: r[17] });

export interface Contact {
  name: string;
  email: string;
  phone: string;
}
export interface NoticeDetail extends Notice {
  description: string;
  contacts: Contact[];
  link: string;
  setAsideName: string;
  /** Sentence behind `sole`, so a person can judge it. */
  soleQuote: string | null;
}

// Clause titles such as "Notice of Set-Aside for, or Sole-Source Award to, SDVOSB Concerns" are in every set-aside notice.
const SOLE = /notice of intent to (?:sole[- ]source|award|negotiate)|\bintends? to (?:award|issue|negotiate|procure|purchase|enter|solicit|sole)[^.]{0,120}\b(?:sole[- ]source|only one (?:source|responsible)|single[- ]source)|\bon a (?:sole|single)[- ]source basis|(?<!non-?)\bsole[- ]source (?:procurement|purchase|acquisition|requirement|contract)(?! (?:award )?(?:to|under|authority))|only one responsible source/i;

/** The sentence that says one company is expected to get the work, or null. */
export function soleSource(text: string): string | null {
  const m = SOLE.exec(text);
  if (!m) return null;
  let from = m.index;
  while (from > 0 && m.index - from < 140 && !/[.!?]\s/.test(text.slice(from - 2, from))) from--;
  let to = m.index + m[0].length;
  while (to < text.length && to - m.index < 300 && !(/[.!?]/.test(text[to]) && /\s|$/.test(text[to + 1] ?? " "))) to++;
  return text.slice(from, to + 1).replace(/\s+/g, " ").trim();
}

const SMALL_WORDS = new Set(["and", "of", "the", "for", "in", "on", "at", "to"]);
const KEEP = new Set("GSA PBS DLA NASA FEMA VA FDA NIH CDC USDA NOAA US USA FAA TSA ICE CBP USCG NAVSUP NAVAIR NAVSEA NAVFAC FAS ACC MICC AFLCMC AFSC USACE FBI ATF DEA FBOP FPC FCI DISA DHA IT HQ BBG PR DC UK AFB JBSA".split(" "));
/** SAM.gov writes "VETERANS AFFAIRS, DEPARTMENT OF". People read "Department of Veterans Affairs". */
export function agencyName(raw: string): string {
  const s = raw.trim().replace(/\s+/g, " ").replace(/ \(DUNS.*$/i, "").replace(/^DEPT OF DEFENSE$/, "DEPARTMENT OF DEFENSE").replace(/^DEPT OF THE /, "DEPARTMENT OF THE ").replace(/^(.*), (DEPARTMENT OF(?: THE)?|U\.?S\.? ?|UNITED STATES|THE)$/, "$2 $1");
  if (s !== s.toUpperCase()) return s;
  return s
    .split(" ")
    .map((w, i) => {
      if (KEEP.has(w.replace(/[^A-Z]/g, "")) || /\d/.test(w) || /^\([A-Z]{2,12}\)$/.test(w)) return w;
      return i > 0 && SMALL_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w.replace(/[A-Z]+/g, (x) => x[0] + x.slice(1).toLowerCase());
    })
    .join(" ");
}
/** Drops the product or service code some offices put in front of a title, as in "D--Help desk support". */
export const cleanTitle = (s: string) => s.replace(/^\s*[0-9A-Z]{1,4}\s?--\s*/, "").trim() || s.trim();

/** When an offer is due, as a moment. A date alone means the end of that day; a time with no zone is read as Eastern. */
export function dueAt(due: string): number | null {
  if (!due) return null;
  const t = Date.parse(due.length === 10 ? `${due}T23:59:59-05:00` : /(Z|[+-]\d\d:?\d\d)$/.test(due) ? due : `${due}-05:00`);
  return Number.isNaN(t) ? null : t;
}
export const daysLeft = (due: string, now = Date.now()): number | null => {
  const t = dueAt(due);
  return t === null ? null : Math.floor((t - now) / 86_400_000);
};
/** "Jan 20, 2027, 2:00 PM (UTC−5)": the office's own clock, exactly as published. */
export function dueText(due: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(due);
  if (!m) return "No due date given";
  const day = new Date(`${m[1]}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  if (!m[2]) return day;
  const h = Number(m[2]);
  const zone = !m[4] ? "" : m[4] === "Z" ? " (UTC)" : ` (UTC${m[4][0] === "-" ? "−" : "+"}${Number(m[4].slice(1, 3))}${m[4].endsWith("00") ? "" : `:${m[4].slice(-2)}`})`;
  return `${day}, ${h % 12 || 12}:${m[3]} ${h < 12 ? "AM" : "PM"}${zone}`;
}
/** "due today", "due tomorrow", "due in 12 days". */
export function dueSoon(due: string, now = Date.now()): string {
  const d = daysLeft(due, now);
  if (d === null) return "No due date";
  if (d < 0) return "Past due";
  const hours = Math.floor((dueAt(due)! - now) / 3_600_000);
  return d === 0 ? (hours < 1 ? "Due within the hour" : `Due in ${hours} hour${hours === 1 ? "" : "s"}`) : d === 1 ? "Due in 1 day" : `Due in ${d} days`;
}
