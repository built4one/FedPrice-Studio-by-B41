import { describe, expect, it, vi } from "vitest";
import { fit } from "@/lib/capture/fit";
import { pack, type Notice } from "@/lib/capture/notices";
import { toIndex } from "@/lib/capture/search";
import { codesFor, openFor, shortlist } from "@/lib/capture/shortlist";
import { looksLikeSite, nextPages, readHtml, readSite, siteAddress } from "@/lib/capture/site";
import { Profile } from "@/lib/capture/types";
import { sameSort, WORK_KINDS } from "@/lib/capture/work";
import { industry } from "@/lib/reference/naics";
import { get, isPublic, readCompanySite, type Get } from "@/lib/server/site";

const PRIVATE: Record<string, string[]> = { "inside.example.com": ["127.0.0.1"], "cloud.example.com": ["169.254.169.254"], "mixed.example.com": ["93.184.215.14", "10.0.0.5"], "six.example.com": ["::ffff:10.0.0.1"] };
vi.mock("node:dns", async (load) => ({
  ...(await load<typeof import("node:dns")>()),
  lookup: (host: string, _o: unknown, done: (e: Error | null, a?: Array<{ address: string; family: number }>) => void) => (PRIVATE[host] ? done(null, PRIVATE[host].map((address) => ({ address, family: address.includes(":") ? 6 : 4 }))) : done(Object.assign(new Error("not found"), { code: "ENOTFOUND" }))),
}));

const HOME = `<html><head><title>Home | Acme Building Services</title><meta name="description" content="Custodial and grounds care for federal buildings."><script>var naics = "NAICS 111110"</script></head>
<body><nav><ul><li><a href="/">Home</a></li><li><a href="/services">Services</a></li><li><a href="/blog/cloud-tips">Cloud tips</a></li><li><a href="https://other.example.org/services">Partner services</a></li><li><a href="/files/Acme-Capability-Statement.pdf">Capability Statement</a></li></ul></nav>
<h1>Clean buildings, on schedule</h1><p>Acme is an SBA certified 8(a) and service-disabled veteran-owned small business.</p><p>We help HUBZone firms find their first job.</p><footer>12 Main St, Norfolk, VA 23510</footer></body></html>`;
const SERVICES = `<html><head><title>Services | Acme</title></head><body><h2>Janitorial Services</h2><h2>Lawn Care</h2><h2>Pest Control</h2><p>Ask about training.</p><h3>NAICS Codes</h3><ul><li>561720 Janitorial Services</li><li>561730 Landscaping</li><li>999999 Not real</li></ul><p>Call 555123 today</p></body></html>`;
const read = () => readSite("acme.example.com", [readHtml(HOME, "https://acme.example.com/"), readHtml(SERVICES, "https://acme.example.com/services")], { "pest control": "561710" });
const pages = (map: Record<string, string | number>): Get => async (url) => {
  const v = map[url];
  if (v === undefined) throw new Error("unreachable");
  return { url, status: typeof v === "number" ? v : 200, type: "text/html; charset=utf-8", body: Buffer.from(typeof v === "number" ? "" : v) };
};

describe("website addresses", () => {
  it("accepts what people type and refuses what isn't a public website", () => {
    expect(["acme.com", "www.acme.com/about", "http://acme.co.uk", "HTTPS://Acme.com"].map((s) => siteAddress(s)?.protocol ?? null)).toEqual(["https:", "https:", "http:", "https:"]);
    for (const bad of ["", "roof repair", "localhost", "http://localhost:3000", "127.0.0.1", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "acme.com:8080", "https://me:pw@acme.com", "ftp://acme.com", "file:///etc/passwd", "me@acme.com", "db.internal", "printer.local", "http://169.254.169.254/latest"]) expect([bad, siteAddress(bad)]).toEqual([bad, null]);
    expect(["acme.com", "acme.com/services", "www.acme.xyz", "janitorial", "W912QR.27", "node.js", "it support"].map(looksLikeSite)).toEqual([true, true, true, false, false, false, false]);
  });

  it("knows a private network address in every form", () => {
    for (const ip of ["10.1.2.3", "127.0.0.1", "169.254.169.254", "172.20.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::a00:1", "2002:7f00:1::", "2001:db8::1", "nonsense"]) expect([ip, isPublic(ip)]).toEqual([ip, false]);
    for (const ip of ["93.184.215.14", "8.8.8.8", "172.32.0.1", "2606:4700::6810:1", "2a00:1450:4001::200e"]) expect([ip, isPublic(ip)]).toEqual([ip, true]);
  });

  it("won't connect when a public name points inside, even if only one of its addresses does", async () => {
    for (const host of Object.keys(PRIVATE)) for (const scheme of ["http", "https"]) await expect(get(`${scheme}://${host}/`, 1_000, Date.now() + 3_000)).rejects.toMatchObject({ code: "EPRIVATE" });
    await expect(get("http://127.0.0.1/", 1_000, Date.now() + 3_000)).rejects.toThrow("Not a public web address");
    await expect(readCompanySite("inside.example.com")).rejects.toThrow("couldn't open that site");
  });
});

describe("reading a company's site", () => {
  it("finds the work, codes, certifications and place, each with the words it came from", () => {
    const r = read();
    expect(r.name).toBe("Acme Building Services");
    expect(r.offers.map((o) => o.text)).toEqual(expect.arrayContaining(["janitorial", "landscaping", "pest control"]));
    // A passing mention isn't a service.
    expect(r.offers.map((o) => o.text)).not.toContain("training");
    expect(r.offers.find((o) => o.text === "janitorial")).toMatchObject({ main: true, page: 1, quote: "Janitorial Services" });
    // Only real codes, only near the word NAICS, and never from a script.
    expect(r.codes.map((c) => c.code)).toEqual(["561720", "561730"]);
    expect(r.statuses.map((s) => [s.status, s.sure])).toEqual(expect.arrayContaining([["8a", true], ["sdvosb", true], ["hubzone", false]]));
    expect(r.statuses.map((s) => s.status)).not.toContain("vosb");
    expect(r.small?.quote).toContain("small business");
    expect(r.states).toMatchObject([{ state: "VA", page: 0 }]);
  });

  it("picks the pages worth reading and stays on the same site", () => {
    const { pages: next, pdf } = nextPages("https://acme.example.com/", readHtml(HOME, "https://acme.example.com/").links, 5);
    expect([next, pdf]).toEqual([["https://acme.example.com/services"], "https://acme.example.com/files/Acme-Capability-Statement.pdf"]);
  });

  it("tries the site's other address, and says plainly why a site can't be read", async () => {
    const shell = "<html><head><title>One moment</title></head><body><p>Checking your browser</p></body></html>";
    const r = await readCompanySite("www.acme.example.com", pages({ "https://www.acme.example.com/": shell, "https://acme.example.com/": HOME, "https://acme.example.com/services": SERVICES }));
    expect([r.site, r.pages.length, r.codes.length]).toEqual(["acme.example.com", 2, 2]);
    await expect(readCompanySite("acme.example.com", pages({ "https://acme.example.com/": shell }))).rejects.toThrow("almost no text");
    await expect(readCompanySite("acme.example.com", pages({ "https://acme.example.com/": 403 }))).rejects.toThrow("turns away automated visits");
    await expect(readCompanySite("acme.example.com", pages({}))).rejects.toThrow("couldn't open that site");
    await expect(readCompanySite("acme.example.com", pages({ "https://acme.example.com/": `<title>acme.example.com is for sale</title><p>${"Buy this domain today. ".repeat(20)}</p>` }))).rejects.toThrow("no company site");
    await expect(readCompanySite("not a site")).rejects.toThrow("Enter a website address");
  });

  it("copes with broken and hostile markup quickly", () => {
    const t = performance.now();
    readHtml(`${"<a href=".repeat(20_000)}${"<script>".repeat(5_000)}${"<li>".repeat(50_000)}${"<!--".repeat(5_000)}`, "https://acme.example.com/");
    readHtml("<p>".padEnd(1_500_000, "a "), "https://acme.example.com/");
    expect(performance.now() - t).toBeLessThan(4_000);
  });
});

const NOW = Date.UTC(2026, 11, 24, 17);
const notice = (n: Partial<Notice>): Notice => ({ id: "0".repeat(32), title: "Work", number: "", agency: "Department of the Army", office: "Department of the Army", posted: "2026-12-20T10:00", kind: "solicitation", setAside: "SBA", due: "2027-01-20T14:00:00-05:00", naics: "561720", psc: "S201", city: "", state: "VA", preview: "", sole: false, updates: 0, at: 0, size: 0, ...n });
const indexOf = (ns: Notice[]) => toIndex({ asOf: "2026-12-24T04:00:00Z", version: "1", setAsides: {}, rows: ns.map((n, i) => pack({ ...n, id: String(i + 1).repeat(32).slice(0, 32) })) } as Parameters<typeof toIndex>[0], NOW);

describe("the shortlist", () => {
  const index = indexOf([
    notice({ title: "Custodial Services, Fort Lee" }),
    notice({ title: "Grounds Maintenance", naics: "561730", setAside: "HZC" }),
    notice({ title: "Custodial Services closing tomorrow", due: "2026-12-26T09:00:00-05:00" }),
    notice({ title: "BRUSH,ELECTRICAL CONTACT", naics: "335999", setAside: "" }),
    notice({ title: "Sources sought: mowing", naics: "561730", kind: "sources" }),
    notice({ title: "Bearing, ball", naics: "332991", setAside: "" }),
    notice({ title: "Window cleaning and other upkeep" }),
  ]);
  const p = Profile.parse({ offers: ["janitorial", "landscaping", "electrical"], naics: ["561720", "561730"], small: "yes", statuses: ["8a"] });

  it("keeps work the company does, may bid on and has time for, and counts what it left out", () => {
    const r = shortlist(index, p, NOW);
    expect(r.now.map((x) => [x.n.id[0], x.offers])).toEqual([["1", ["janitorial"]], ["7", []]]);
    expect(r.early.map((x) => x.n.id[0])).toEqual(["5"]);
    expect([r.barred, r.late, r.total]).toEqual([1, 1, { now: 2, early: 1 }]);
    const cut = shortlist(index, p, NOW, 1);
    expect([cut.now.length, cut.total.now]).toEqual([1, 2]);
    expect(r.now[0].fit).toMatchObject({ label: "Strong fit" });
    expect(r.now[0].fit.reasons.map((x) => x.text)).toContain("The title names work you do: janitorial");
  });

  it("doesn't mistake a part for a service", () => {
    expect([sameSort("electrical", "335999"), sameSort("electrical", "238210"), sameSort("batteries", "335910"), sameSort("something else", "335999")]).toEqual([false, true, true, true]);
    expect([openFor(index, "electrical"), openFor(index, "janitorial")]).toEqual([0, 2]);
    expect(fit(p, { ...notice({ title: "BRUSH,ELECTRICAL CONTACT", naics: "335999" }) }, NOW).reasons.some((x) => x.text.includes("names work you do"))).toBe(false);
  });

  it("suggests real industry codes for a site that lists none", () => {
    expect(codesFor(read().offers).slice(0, 2)).toEqual(expect.arrayContaining(["561720"]));
    expect(WORK_KINDS.flatMap((w) => w.codes).filter((c) => !industry(c))).toEqual([]);
    const names = WORK_KINDS.flatMap((w) => w.same);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
});
