import { industry } from "../reference/naics";
import { flat } from "./phrases";
import type { Status } from "./types";
import { WORK_KINDS } from "./work";
import { plainText } from "./words";

// Turns a company's web pages into facts with the words they came from. It only reports what the site says: a person confirms it.

export interface Quoted {
  /** The words on the site. */
  quote: string;
  /** Which page, as a position in `pages`. */
  page: number;
}
export interface SiteRead {
  /** Host name without "www". */
  site: string;
  name: string;
  pages: Array<{ url: string; title: string }>;
  codes: Array<Quoted & { code: string }>;
  statuses: Array<Quoted & { status: Status; sure: boolean }>;
  small: Quoted | null;
  states: Array<Quoted & { state: string }>;
  /** Kinds of work, best first, in words that find notices. */
  offers: Array<Quoted & { text: string; codes: string[]; /** Prominent enough to start ticked. */ main: boolean }>;
}
export interface Block {
  kind: "head" | "item" | "text";
  text: string;
}
export interface WebPage {
  url: string;
  title: string;
  name: string;
  about: string;
  blocks: Block[];
  links: Array<{ href: string; text: string }>;
}

/** The address someone typed, or null when it can't be a public website. */
export function siteAddress(typed: string): URL | null {
  const t = typed.trim();
  if (!t || /\s/.test(t) || t.length > 300 || t.includes("@")) return null;
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!/^https?:$/.test(u.protocol) || u.port || u.username || u.password) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]+)$/.test(host) || /\.(?:local|localhost|internal|intranet|lan|home|corp|test|invalid|onion|arpa)$/.test(host)) return null;
  return u;
}
/** Whether a search looks like a web address, so the search box can offer to read it. Needs a common ending, because "node.js" has a dot too. */
export const looksLikeSite = (t: string) => siteAddress(t) !== null && (/^https?:\/\/|^www\./i.test(t.trim()) || /\.(?:com|net|org|us|biz|co|io|info|tech|pro|llc|inc|solutions|services|consulting|construction|gov|ai|dev|group|company)(?:\/|$)/i.test(t.trim()));
export const bareHost = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, "");

const attribute = (tag: string, name: string) => plainText(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag)?.slice(1).find((x) => x !== undefined) ?? "");
const meta = (html: string, key: string) => {
  for (const [tag] of html.slice(0, 200_000).matchAll(/<meta\b[^>]{0,2000}>/gi)) if (new RegExp(`(?:name|property)\\s*=\\s*["']?${key}["'\\s>]`, "i").test(tag)) return attribute(tag, "content");
  return "";
};

/** A page as headings, list items and text. Works on the markup as sent, without running its scripts. */
export function readHtml(html: string, url: string): WebPage {
  const body = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript|svg|template|iframe|form|select)\b[\s\S]*?<\/\1\s*>/gi, " ");
  const links = [...body.matchAll(/<a\b([^>]{0,3000})>([\s\S]{0,1500}?)<\/a\s*>/gi)].map((m) => ({ href: attribute(m[1], "href"), text: line(m[2]) })).filter((l) => l.href);
  const blocks: Block[] = [];
  let kind = "text" as Block["kind"];
  let held = "";
  const flush = () => {
    const t = line(held);
    if (t.length > 1) blocks.push({ kind, text: t.slice(0, 1200) });
    held = "";
  };
  for (const part of body.split(/(<\/?(?:h[1-6]|p|div|li|ul|ol|td|th|tr|table|section|article|header|footer|nav|main|br|title|dt|dd|button|figcaption|blockquote|a)\b[^>]*>)/i)) {
    const tag = /^<(\/?)([a-z0-9]+)/i.exec(part);
    if (!tag || !/^<\/?(?:h[1-6]|p|div|li|ul|ol|td|th|tr|table|section|article|header|footer|nav|main|br|title|dt|dd|button|figcaption|blockquote|a)\b/i.test(part)) {
      held += part;
      continue;
    }
    const name = tag[2].toLowerCase();
    // A link inside a sentence is part of the sentence. On its own it is a menu entry.
    if (name === "a") continue;
    flush();
    kind = tag[1] ? "text" : /^h[1-6]$/.test(name) || name === "title" ? "head" : /^(?:li|dt|td|th|button)$/.test(name) ? "item" : kind === "item" || kind === "head" ? kind : "text";
  }
  flush();
  const title = line(/<title[^>]*>([\s\S]{0,500}?)<\/title/i.exec(html)?.[1] ?? "");
  return { url, title, name: meta(html, "og:site_name"), about: meta(html, "description") || meta(html, "og:description"), blocks, links };
}
const line = (s: string) => plainText(` ${s.replace(/<[^>]*>/g, " ")} `).replace(/\s+/g, " ").trim();

const WORTH: Array<[RegExp, number]> = [
  [/capabilit(?:y|ies)|naics/, 10],
  [/\bservices?\b|what we do|solutions|expertise/, 8],
  [/government|federal|contract vehicle|contracts?\b|past performance/, 7],
  [/certif|socio ?economic/, 6],
  [/\babout\b|who we are|company|overview/, 5],
  [/products?|industries|projects|specialt/, 4],
];
/** The pages most likely to say what the company does, best first. Stays on the same website. */
export function nextPages(base: string, links: WebPage["links"], max: number): { pages: string[]; pdf: string | null } {
  const home = new URL(base);
  const seen = new Set([home.pathname.replace(/\/$/, "")]);
  const pages: Array<{ url: string; score: number }> = [];
  let pdf: { url: string; score: number } | null = null;
  for (const l of links) {
    let u: URL;
    try {
      u = new URL(l.href, base);
    } catch {
      continue;
    }
    u.hash = "";
    const words = flat(`${l.text} ${u.pathname.replace(/[-_/.]+/g, " ")}`);
    const isPdf = /\.pdf$/i.test(u.pathname);
    // Capability statements are often kept on the website builder's file server.
    if (isPdf && siteAddress(u.href) && /capab|statement|brochure|overview|line card|one pager|naics/.test(words)) {
      const score = /capab/.test(words) ? 2 : 1;
      if (!pdf || score > pdf.score) pdf = { url: u.href, score };
      continue;
    }
    if (!siteAddress(u.href) || bareHost(u) !== bareHost(home)) continue;
    const key = u.pathname.replace(/\/$/, "");
    if (seen.has(key) || /\.(?:jpe?g|png|gif|svg|webp|zip|docx?|xlsx?|pptx?|mp4|ics|xml|pdf)$/i.test(key) || /\b(?:blog|news|careers?|jobs?|login|cart|privacy|terms|events?|press|tag|category|author)\b/.test(words)) continue;
    seen.add(key);
    const score = WORTH.reduce((t, [re, n]) => Math.max(t, re.test(words) ? n : 0), 0) - (key.split("/").length > 3 ? 2 : 0);
    if (score > 0) pages.push({ url: u.href, score });
  }
  return { pages: pages.sort((a, b) => b.score - a.score).slice(0, max).map((p) => p.url), pdf: pdf?.url ?? null };
}

const STATE_NAMES: Record<string, string> = Object.fromEntries("Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,Florida FL,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,West Virginia WV,Wisconsin WI,Wyoming WY,District of Columbia DC,Puerto Rico PR,Guam GU".split(",").map((s) => [s.slice(0, -3), s.slice(-2)]));
const ABBREVIATIONS = new Set(Object.values(STATE_NAMES));

const STATUSES: Array<[Status, RegExp]> = [
  ["8a", /\b8 ?\( ?a ?\)|\b8a\b(?= (?:certified|program|small|company|firm|participant|stars))/i],
  ["hubzone", /\bhub ?zone\b/i],
  ["sdvosb", /\bSD-?VOSB\b|service[- ]disabled[, -]+veteran/i],
  ["edwosb", /\bEDWOSB\b|economically[- ]disadvantaged (?:women|woman)/i],
  ["wosb", /\bWOSB\b|\bwom[ae]n[- ]owned/i],
  ["vosb", /\bVOSB\b|(?<!disabled[ ,-]{1,3})\bveteran[- ]owned/i],
  ["indian", /\b(?:indian|native american|alaska native|tribally?)[- ]owned|\bISBEE\b/i],
];
const around = (text: string, at: number, length: number, room = 70) => {
  const [a, b] = [Math.max(0, at - room), Math.min(text.length, at + length + room)];
  return `${a > 0 ? "…" : ""}${text.slice(a > 0 ? text.indexOf(" ", a) + 1 || a : 0, b < text.length ? Math.max(at + length, text.lastIndexOf(" ", b)) : b).trim()}${b < text.length ? "…" : ""}`;
};

// Words that join phrases, and words every company uses about itself.
const JOIN = new Set("a an and are as at be been but by can for from had has have how i if in into is it its may more most not of on or our out over so than that the their them then these they this those to up us was we were what when where which who why will with you your all any also both each every across through while within without about after before between during under per via etc llc inc corp co ltd".split(" "));
const EMPTY = new Set("home contact menu skip content search login read learn view more click here copyright rights reserved privacy policy terms phone email fax address today call get started welcome company companies business businesses client clients customer customers team teams people partner partners partnership mission vision value values quality trusted trust experience experienced expert experts expertise professional professionals best leading leader leaders innovative innovation solution solutions service services capability capabilities provide provides providing provider offer offers offering deliver delivers delivering delivery support supports supporting work works working need needs help helps helping ensure ensures success successful years year time new high wide full range world class government federal state local commercial private public agency agencies department industry industries sector contract contracts contracting contractor contractors award awards awarded small large owned certified certification certifications veteran woman women minority disabled disadvantaged sba gsa schedule naics code codes cage duns uei sam registered number statement download pdf past performance news careers blog about overview key core competencies differentiators project projects program programs management manager manage managed product products system systems process processes result results meet meets requirements needs unique proven commitment committed dedicated excellence integrity safety strategic strategy approach based include includes including various other others many well one two three first use using used make makes making part cost effective efficient efficiency reliable timely unit office offices location locations hours open monday friday united states america american national international usa".split(" "));
export const isEmptyWord = (w: string) => EMPTY.has(w) || JOIN.has(w);
/** Plural and singular count as the same word. */
export const single = (w: string) => (w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 4 && w.endsWith("s") && !/(?:ss|us|is)$/.test(w) ? w.slice(0, -1) : w);

/** Runs of one to four words that could name a kind of work. */
export function runs(text: string): string[] {
  const out: string[] = [];
  // Punctuation ends a phrase: "painting, roofing" is two things.
  for (const piece of text.toLowerCase().split(/[^\p{L}\p{N}&/' -]+|\s[-/]\s/u)) {
    const words = piece.replace(/['’]s\b/g, "").split(/[\s/-]+/).filter(Boolean);
    for (let i = 0; i < words.length; i++) {
      for (let n = 1; n <= 4 && i + n <= words.length; n++) {
        const run = words.slice(i, i + n);
        if (JOIN.has(run[0]) || JOIN.has(run[n - 1]) || run.every(isEmptyWord) || run.some((w) => w.length < 2 || /^\d+$/.test(w) || w === "&")) continue;
        out.push(run.map((w, k) => (k === n - 1 ? single(w) : w)).join(" "));
      }
    }
  }
  return out;
}

// Words from the Census names that are also ordinary words on a website.
const LOOSE = new Set("book books game games link links portal credit cleaning outdoor art arts gift gifts card cards video audio music film movie sport sports travel flower coin custom educational engineering security insulated powdered artificial compensation dating metal metals glass paper plastic plastics chemical chemicals machine machinery tool tools part parts equipment light lighting lights sign window windows door doors food foods wine water ice oil gas coal steel wood lumber stone sand gravel concrete bag bags box boxes bottle bottles label labels tape rope wire wires cable cables chain chains belt belts spring springs filter filters motor motors engine engines brake brakes wheel wheels battery batteries lamp lamps clock clocks watch watches ring rings frame frames mirror mirrors picture pictures photo photos poster posters calendar calendars magazine magazines newspaper newspapers newsletter directory database databases software computer computers printer printers scanner monitor monitors keyboard speaker speakers telephone telephones radio radios television antenna satellite navigation instrument instruments laboratory research testing inspection training consulting design planning management marketing advertising insurance legal medical dental health hospital clinic nursing pharmacy drug drugs vitamin hotel motel restaurant bar club theater museum library school college university church temple bank loan mortgage investment trust fund real estate rental leasing storage warehouse transportation shipping delivery mail postal messenger courier taxi bus truck trucks trailer trailers boat boats ship ships airplane aircraft helicopter train railroad road roads bridge bridges tunnel dam dams canal harbor port dock pier airport station terminal garage parking building buildings house houses home homes apartment apartments office offices store stores shop shops market markets mall plaza park parks garden gardens farm farms ranch forest mine mines quarry well wells pipeline pipelines power electric nuclear solar wind data hosting event events leadership career coaching recreation youth community family adult senior veteran veterans women men children baby pet pets animal animals dog dogs cat cats bird fish horse cattle cow pig sheep goat chicken".split(" "));

/** Named on nearly every company's site, so these need more than a passing mention. */
const EVERYONE = new Set(["training", "marketing", "website", "electronics", "industrial supplies", "administrative support", "logistics", "investigation"]);

/** What a site says it does: first against the kinds of work agencies buy, then against the Census list for everything else. */
function offersOf(pages: WebPage[], phrases: Map<string, Quoted & { weight: number }>, exact: Set<string>, names: Record<string, string>): SiteRead["offers"] {
  const listed = new Set([...exact].map((c) => c.slice(0, 4)));
  const flats = pages.map((p) => p.blocks.map((b) => ({ b, t: flat(b.text), w: weigh(p, b) })));
  const fits = (codes: string[]) => codes.some((c) => listed.has(c.slice(0, 4)));
  const found: Array<SiteRead["offers"][number] & { weight: number }> = [];
  for (const k of WORK_KINDS) {
    let best: (Quoted & { w: number }) | null = null;
    let weight = 0;
    const seen = new Set<string>();
    flats.forEach((blocks, page) => {
      for (const { b, t, w } of blocks) {
        const own = k.same.some((s) => t.includes(` ${s} `) || t.includes(` ${s}s `));
        if (!own && !k.signs.some((s) => t.includes(` ${s} `) || t.includes(` ${s}s `))) continue;
        // Menus repeat on every page. Only the first copy counts.
        if (seen.has(t)) continue;
        seen.add(t);
        const v = own ? w : w * 0.8;
        weight += v;
        if (!best || v > best.w) best = { quote: b.text.slice(0, 140), page, w: v };
      }
    });
    if (best !== null && weight * (fits(k.codes) ? 1.6 : 1) >= (EVERYONE.has(k.name) ? 6 : 2.4)) found.push({ main: false, text: k.name, codes: k.codes, quote: (best as Quoted).quote, page: (best as Quoted).page, weight: Math.min(weight, 14) * (fits(k.codes) ? 1.6 : 1) });
  }
  const covered = new Set(found.flatMap((f) => f.codes));
  const said = flat(found.map((f) => WORK_KINDS.find((k) => k.name === f.text)!).flatMap((k) => [...k.same, ...k.signs]).join(" , "));
  const extra: typeof found = [];
  for (const [text, p] of phrases) {
    const codes = Object.hasOwn(names, text) ? names[text].split(" ") : null;
    if (!codes) continue;
    const words = text.split(" ");
    const telling = words.filter((w) => !isEmptyWord(w) && !LOOSE.has(w)).length;
    if (!telling || p.weight < 3 || (words.length === 1 && !codes.some((c) => exact.has(c))) || said.includes(` ${text} `) || (codes.some((c) => covered.has(c)) && !fits(codes)) || (listed.size > 2 && !fits(codes))) continue;
    if (extra.some((e) => ` ${e.text} `.includes(` ${text} `) || ` ${text} `.includes(` ${e.text} `))) continue;
    extra.push({ main: false, text, codes, quote: p.quote, page: p.page, weight: p.weight * (fits(codes) ? 1.4 : 0.7) });
  }
  extra.sort((a, b) => b.weight - a.weight);
  const all = [...found, ...extra.slice(0, 6)].sort((a, b) => b.weight - a.weight).slice(0, 16);
  // A site that lists its industry codes has said what it does. Otherwise the most prominent ones are the best guess.
  const coded = listed.size > 0 && all.some((o) => fits(o.codes));
  return all.map(({ text, codes, quote, page, weight }, i) => ({ text, codes, quote, page, main: coded ? fits(codes) : i < 10 && weight >= all[0].weight * 0.3 }));
}
/** A short heading or list entry is how a site names a service. The same words in a paragraph count for less. */
function weigh(p: WebPage, b: Block): number {
  const words = b.text.split(/\s+/).length;
  const service = /capabilit|service|solution|what.we.do|naics|expertise/i.test(`${p.url} ${p.title}`) ? 1.4 : 1;
  return service * (b.text === p.title || p.title.includes(b.text) && b.kind === "head" ? 3 : b.kind === "head" && words <= 8 ? 4 : b.kind === "item" && words <= 8 ? 3 : words <= 6 ? 2 : b.text === p.about ? 2.4 : b.kind === "text" ? 0.6 : 1);
}

/** `names` is the Census list, passed in because it is large and only the server needs it. */
export function readSite(site: string, pages: WebPage[], names: Record<string, string> = {}): SiteRead {
  const codes = new Map<string, SiteRead["codes"][number]>();
  const statuses = new Map<Status, SiteRead["statuses"][number]>();
  const states = new Map<string, SiteRead["states"][number]>();
  const phrases = new Map<string, Quoted & { weight: number }>();
  let small: Quoted | null = null;
  pages.forEach((p, page) => {
    const text = p.blocks.map((b) => b.text).join(" \n ");
    // Six digits are only an industry code on a page that talks about them, and only if the code exists.
    if (/\bNAICS\b/i.test(text)) {
      for (const m of text.matchAll(/(?<![\d$#.-])(\d{6})(?![\d-])/g)) if (industry(m[1]) && !codes.has(m[1]) && /\bNAICS\b/i.test(text.slice(Math.max(0, m.index - 4_000), m.index + 400))) codes.set(m[1], { code: m[1], quote: around(text, m.index, 6, 50).replace(/\s+/g, " "), page });
    }
    for (const b of p.blocks) {
      for (const [status, re] of STATUSES) {
        const m = re.exec(b.text);
        if (!m) continue;
        const quote = around(b.text, m.index, m[0].length);
        // "We help 8(a) firms" is about somebody else.
        const others = /\b(?:help|assist|partner(?:s|ed|ing)? with|support(?:s|ing)?|for|your|seeking|become|apply|application|consult\w*|team(?:s|ed|ing)? with|network of)\b[^.]{0,60}$/i.test(b.text.slice(0, m.index));
        const sure = !others && (/\bcertified\b|\bwe are\b|\bis an?\b|\bowned (?:and operated|small business)|\bverified\b|\bCVE\b/i.test(quote) || b.text.length < 90);
        const have = statuses.get(status);
        if (!have || (sure && !have.sure)) statuses.set(status, { status, quote, page, sure });
      }
      const s = /\bsmall (?:and |, )?(?:\w+[- ]){0,4}business(?:es)?\b/i.exec(b.text);
      if (!small && s && /\b(?:certified|we are|is an?|owned|SBA)\b/i.test(b.text) && !/\bfor small business|help(?:s|ing)? small|to small business/i.test(b.text)) small = { quote: around(b.text, s.index, s[0].length), page };
      for (const m of b.text.matchAll(/,\s*(?:([A-Z]{2})|([A-Z][a-z]+(?: [A-Z][a-z]+)?))\.?,?\s+\d{5}(?:-\d{4})?\b/g)) {
        const st = m[1] && ABBREVIATIONS.has(m[1]) ? m[1] : m[2] ? STATE_NAMES[m[2]] : undefined;
        if (st && !states.has(st)) states.set(st, { state: st, quote: around(b.text, m.index, m[0].length, 40), page });
      }
      if (/\b(?:serving|serves?|service area|locations?|offices in|coverage)\b/i.test(b.text)) for (const [name, st] of Object.entries(STATE_NAMES)) if (!states.has(st) && new RegExp(`(?<!West )(?<!New )\\b${name}\\b(?!,? ?D\\.?C)`).test(b.text)) states.set(st, { state: st, quote: b.text.slice(0, 120), page });

      const weight = weigh(p, b);
      for (const run of new Set(runs(b.text.slice(0, 1_200)))) {
        const have = phrases.get(run);
        if (!have) phrases.set(run, { weight, quote: b.text.slice(0, 140), page });
        else {
          // Menus repeat on every page, so a phrase earns less each time it shows up.
          have.weight += weight / (1 + have.weight);
          if (weight > 3 && b.text.length < have.quote.length) Object.assign(have, { quote: b.text.slice(0, 140), page });
        }
      }
    }
  });
  if (statuses.get("sdvosb")?.sure || statuses.get("sdvosb")) statuses.delete("vosb");
  if (statuses.get("edwosb")) statuses.delete("wosb");
  if (!small) {
    const owner = [...statuses.values()].find((s) => s.sure);
    if (owner) small = { quote: owner.quote, page: owner.page };
  }
  const home = pages[0];
  const titles = `${home?.name ?? ""} | ${home?.title ?? ""}`.split(/\s[|–—:•-]\s|\s\|\s?/).map((t) => t.trim()).filter((t) => t && !/^(?:home ?(?:page)?|welcome.*|index)$/i.test(t));
  const name = (titles.sort((a, b) => overlap(b, site) - overlap(a, site) || a.length - b.length)[0] ?? site).slice(0, 80);
  return {
    site,
    name,
    pages: pages.map((p) => ({ url: p.url, title: p.title.slice(0, 120) || new URL(p.url).pathname })),
    codes: [...codes.values()].slice(0, 30),
    statuses: [...statuses.values()],
    small,
    states: [...states.values()].slice(0, 12),
    offers: offersOf(pages, phrases, new Set(codes.keys()), names),
  };
}
const overlap = (title: string, site: string) => title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && site.includes(w)).length;
