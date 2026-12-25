import "server-only";
import { lookup as resolve } from "node:dns";
import { request as plain, type IncomingMessage } from "node:http";
import { request as secure } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";
import { extractText, getDocumentProxy } from "unpdf";
import workNames from "@/data/work-names.json";
import { bareHost, nextPages, readHtml, readSite, siteAddress, type SiteRead, type WebPage } from "../capture/site";
import { UserError } from "./session";

// Reads a few pages of a website someone names. Anyone can name any address, so this must never reach a private network:
// only ordinary web ports, only names that resolve to public addresses, checked again at the moment of connecting and on every redirect.

const MAX_HTML = 2_000_000;
const MAX_PDF = 8_000_000;
const PAGES = 7;
const BUDGET = 20_000;

const privateNets = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) privateNets.addSubnet(net, bits, "ipv4");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) privateNets.addSubnet(net, bits, "ipv6");

/** Whether an address is on the open internet. */
export function isPublic(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return !privateNets.check(ip, "ipv4");
  // Mapped, translated and local forms all fall outside the one block that is handed out for public use.
  return kind === 6 && publicV6.check(ip, "ipv6") && !privateNets.check(ip, "ipv6");
}

/** Used for the connection itself, so a name can't pass a check and then point somewhere else. */
const publicOnly: LookupFunction = (host, options, done) => {
  resolve(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error, "", 4);
    if (!found.length || found.some((a) => !isPublic(a.address))) return done(Object.assign(new Error("Not a public address"), { code: "EPRIVATE" }), "", 4);
    if (options.all) return (done as (e: null, a: typeof found) => void)(null, found);
    done(null, found[0].address, found[0].family);
  });
};

interface Got {
  url: string;
  status: number;
  type: string;
  body: Buffer;
}
export type Get = (url: string, max: number, until: number) => Promise<Got>;

function unpack(body: Buffer, encoding: string, max: number): Buffer {
  const o = { maxOutputLength: max * 2 };
  if (/gzip/.test(encoding)) return gunzipSync(body, o);
  if (/br/.test(encoding)) return brotliDecompressSync(body, o);
  if (/deflate/.test(encoding)) return inflateSync(body, o);
  return body;
}

const one = (u: URL, max: number, until: number) =>
  new Promise<{ r: IncomingMessage; body: Buffer }>((done, fail) => {
    const left = Math.min(9_000, until - Date.now());
    if (left < 200) return fail(new Error("Out of time"));
    const req = (u.protocol === "https:" ? secure : plain)(u, { lookup: publicOnly, agent: false, headers: { "User-Agent": "Mozilla/5.0 (compatible; FedPrice/1.0; reads a site when its owner asks)", Accept: "text/html,application/xhtml+xml,application/pdf;q=0.9", "Accept-Language": "en-US,en;q=0.9", "Accept-Encoding": "gzip, br" } }, (r) => {
      const parts: Buffer[] = [];
      let size = 0;
      r.on("data", (d: Buffer) => {
        size += d.length;
        if (size > max) return req.destroy(new Error("Too large"));
        parts.push(d);
      });
      r.on("end", () => done({ r, body: Buffer.concat(parts) }));
      r.on("error", fail);
    });
    const timer = setTimeout(() => req.destroy(new Error("Out of time")), left);
    req.on("close", () => clearTimeout(timer));
    req.on("error", fail);
    req.end();
  });

/** One page, following a few redirects. Every hop has to be an ordinary public web address. */
export const get: Get = async (url, max, until) => {
  let next = url;
  for (let hop = 0; hop < 6; hop++) {
    const u = siteAddress(next);
    if (!u) throw new Error("Not a public web address");
    const { r, body } = await one(u, max, until);
    const status = r.statusCode ?? 0;
    if (status >= 300 && status < 400 && r.headers.location) {
      next = new URL(r.headers.location, u).href;
      continue;
    }
    return { url: u.href, status, type: r.headers["content-type"] ?? "", body: unpack(body, r.headers["content-encoding"] ?? "", max) };
  }
  throw new Error("Too many redirects");
};

const pageOf = (g: Got): WebPage | null => {
  if (g.status !== 200 || !/html/i.test(g.type || "text/html")) return null;
  const charset = /charset=["']?([\w-]+)/i.exec(g.type)?.[1] ?? /<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(g.body.subarray(0, 2_000).toString("latin1"))?.[1] ?? "utf-8";
  let text: string;
  try {
    text = new TextDecoder(charset).decode(g.body);
  } catch {
    text = g.body.toString("utf8");
  }
  return readHtml(text, g.url);
};

async function pdfPage(g: Got): Promise<WebPage | null> {
  if (g.status !== 200 || g.body.subarray(0, 1_024).indexOf("%PDF-") < 0) return null;
  const doc = await getDocumentProxy(new Uint8Array(g.body));
  if (doc.numPages > 12) return null;
  const { text } = await extractText(doc, { mergePages: false });
  const lines = text.slice(0, 4).flatMap((t) => t.split(/\n|\s{3,}|[•●▪■]/)).map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => t.length > 1);
  return { url: g.url, title: "Capability statement (PDF)", name: "", about: "", links: [], blocks: lines.slice(0, 600).map((t) => ({ kind: t.split(" ").length <= 8 ? "item" : "text", text: t.slice(0, 1_200) })) };
}

const size = (p: WebPage) => p.blocks.reduce((n, b) => n + b.text.length, 0);
/** Fewer letters than this is a logo and a menu, or a page that needs its scripts. */
const ENOUGH = 250;

/** An address that is for sale, parked, or waiting for its site. Reading one as a company would fill the profile with nonsense. */
function isPlaceholder(p: WebPage): boolean {
  if (/^(?:coming soon|under construction|site not found|default web site page)\b/i.test(p.title) || /godaddy|hugedomains|spaceship|sedo\b|parked/i.test(p.title)) return true;
  return /\bdomain (?:name )?(?:is |may be )?(?:for sale|parked)|buy this domain|this domain is|\b[\w-]+\.(?:com|net|org|us|biz|info|co) is for sale/i.test(`${p.title} ${p.about} ${p.blocks.slice(0, 12).map((b) => b.text).join(" ")}`);
}

/** Reads the home page, then the pages most likely to say what the company does, and a capability statement if there is one. */
export async function readCompanySite(typed: string, fetchPage: Get = get): Promise<SiteRead> {
  const start = siteAddress(typed);
  if (!start) throw new UserError("Enter a website address, such as example.com.");
  const until = Date.now() + BUDGET;
  const other = start.hostname.startsWith("www.") ? start.hostname.slice(4) : `www.${start.hostname}`;
  const tries = [...new Set([start.href, `https://${start.hostname}/`, `https://${other}/`, `http://${start.hostname}/`])];
  let home: Got | null = null;
  let first: WebPage | null = null;
  let refused = 0;
  let opened = false;
  for (const url of tries) {
    try {
      const g = await fetchPage(url, MAX_HTML, until);
      if (g.status !== 200) {
        refused = g.status;
        continue;
      }
      opened = true;
      const p = pageOf(g);
      // Some sites put a robot check on one of their two addresses and not the other.
      if (p && (!first || size(p) > size(first))) [home, first] = [g, p];
      if (first && size(first) >= ENOUGH) break;
    } catch (e) {
      if ((e as { code?: string }).code === "EPRIVATE") break;
    }
  }
  if (!home || !first) throw new UserError(opened ? "That address isn't a web page. Try your home page." : refused === 401 || refused === 403 || refused === 429 ? "That site turns away automated visits, so FedPrice can't read it. Type what you do instead." : "FedPrice couldn't open that site. Check the address, or type what you do instead.", 422);
  if (first.blocks.length < 60 && isPlaceholder(first)) throw new UserError("That address has no company site on it right now. Check the spelling, or type what you do instead.", 422);
  const { pages, pdf } = nextPages(home.url, first.links, PAGES - 1);
  const more = await Promise.all([
    ...pages.map((url) => fetchPage(url, MAX_HTML, until).then(pageOf).catch(() => null)),
    pdf ? fetchPage(pdf, MAX_PDF, until).then(pdfPage).catch(() => null) : null,
  ]);
  const all = [first, ...more.filter((p) => p !== null)];
  for (const p of all) if (p.about) p.blocks.unshift({ kind: "text", text: p.about });
  if (all.reduce((t, p) => t + size(p), 0) < ENOUGH) throw new UserError("There was almost no text to read on that site. Some sites only show their words after running scripts. Type what you do instead.", 422);
  return readSite(bareHost(new URL(home.url)), all, workNames.names as Record<string, string>);
}
