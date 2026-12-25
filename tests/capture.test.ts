import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { keyPhrases, likeness } from "@/lib/capture/awards";
import { changed, factsFrom, followOns, gone } from "@/lib/capture/changes";
import { eachRow, fieldText } from "@/lib/capture/csv";
import { QUESTIONS, verdict } from "@/lib/capture/decide";
import { eligible, fit, isSmall } from "@/lib/capture/fit";
import { agencyName, cleanTitle, daysLeft, dueText, pack, soleSource, workOf, type Notice, type NoticeDetail, type NoticeList } from "@/lib/capture/notices";
import { byUrgency, calendar, federalHolidays, isWorkday, nextStep, planFrom, replan, stageOf, withLog } from "@/lib/capture/plan";
import { costFrom, landed, newQuote, quoteWarnings, requestFor, sharesStatus } from "@/lib/capture/quotes";
import { EMPTY_QUERY, fromParams, industriesFor, parseText, search, toIndex, toParams, type Query } from "@/lib/capture/search";
import { fromAward, fromNotice } from "@/lib/capture/start";
import { bidFrom, newQuotes, withQuotes } from "@/lib/capture/to-bid";
import { emptyProfile, Partner, Profile, QuoteRow, type Opportunity, type SavedOpportunity } from "@/lib/capture/types";
import { plainText } from "@/lib/capture/words";
import { calculate } from "@/lib/engine/calculate";
import { Bid } from "@/lib/engine/types";
import { industry } from "@/lib/reference/naics";
import { buildList } from "@/lib/server/notices";

const NOW = Date.parse("2027-01-04T15:00:00Z"); // A Monday.
const notice = (over: Partial<Notice> = {}): Notice => ({ id: "a".repeat(32), title: "Help desk support", number: "47QTCA27Q0001", agency: "General Services Administration", office: "Federal Acquisition Service", posted: "2027-01-02T10:00", kind: "solicitation", setAside: "SBA", due: "2027-02-01T14:00:00-05:00", naics: "541513", psc: "DF01", city: "Reston", state: "VA", preview: "Tier 1 and 2 support for 900 users", sole: false, updates: 0, at: 0, size: 100, ...over });
const detail = (over: Partial<NoticeDetail> = {}): NoticeDetail => ({ ...notice(), description: "Tier 1 and 2 support for 900 users.", contacts: [{ name: "Pat Lee", email: "pat.lee@example.gov", phone: "" }], link: "https://sam.gov/x", setAsideName: "Small Business Set Aside - Total", soleQuote: null, ...over });
const listOf = (ns: Notice[], asOf = "2027-01-04T04:00:00Z"): NoticeList => ({ asOf, version: "v", setAsides: {}, rows: ns.map(pack) });
const small = Profile.parse({ naics: ["541513", "541512"], small: "yes", receipts: 5_000_000, states: ["VA", "MD"] });
const saved = (doc: Opportunity, over: Partial<SavedOpportunity> = {}): SavedOpportunity => ({ id: "1", rev: 1, doc, bid: null, updatedAt: "2027-01-04T00:00:00Z", ...over });

describe("SAM.gov's file", () => {
  const head = ["NoticeId", "Title", "Sol#", "Department/Ind.Agency", "Sub-Tier", "Office", "PostedDate", "Type", "SetASideCode", "SetASide", "ResponseDeadLine", "NaicsCode", "ClassificationCode", "PopCity", "PopState", "PrimaryContactFullname", "PrimaryContactEmail", "PrimaryContactPhone", "SecondaryContactFullname", "SecondaryContactEmail", "SecondaryContactPhone", "Link", "Description"];
  const row = (over: Record<string, string>) => {
    const base: Record<string, string> = { NoticeId: "b".repeat(32), Title: "D--Janitorial services", "Sol#": "W91234-27-Q-0007", "Department/Ind.Agency": "DEPT OF DEFENSE", "Sub-Tier": "DEPT OF THE ARMY", Office: "MICC", PostedDate: "2027-01-02 09:30:00", Type: "Solicitation", SetASideCode: "SBA", SetASide: "Small Business Set Aside - Total", ResponseDeadLine: "2027-01-20T14:00:00-05:00", NaicsCode: "561720", ClassificationCode: "S201", PopCity: "FAYETTEVILLE", PopState: "NC", PrimaryContactFullname: "Sam Roe", PrimaryContactEmail: "sam@example.mil", Link: "https://sam.gov/workspace/contract/opp/b/view", Description: "Clean \"Building 9\",\ntwice a week." };
    return head.map((h) => `"${({ ...base, ...over }[h] ?? "").replaceAll('"', '""')}"`).join(",");
  };
  const file = (rows: string[]) => new TextEncoder().encode([head.map((h) => `"${h}"`).join(","), ...rows].join("\r\n") + "\r\n");
  async function* cut(bytes: Uint8Array, size: number) {
    for (let i = 0; i < bytes.length; i += size) yield bytes.subarray(i, i + size);
  }

  it("reads quotes, commas and line breaks inside fields, whatever the chunk size", async () => {
    const bytes = file([row({}), row({ Title: "", Description: "" })]);
    for (const size of [1, 7, 64, 100_000]) {
      const seen: string[][] = [];
      const at: number[] = [];
      await eachRow(cut(bytes, size), (r, a) => {
        seen.push(r.fields.map((_, i) => fieldText(r, i)));
        at.push(a);
      });
      expect(seen).toHaveLength(3);
      expect(seen[1].at(-1)).toBe('Clean "Building 9",\ntwice a week.');
      expect(seen[2][1]).toBe("");
      expect(new TextDecoder().decode(bytes.subarray(at[1], at[1] + 34))).toBe(`"${"b".repeat(32)}"`);
    }
  });
  it("keeps open notices, newest version first, and drops awards and closed ones", async () => {
    const b = await buildList(
      cut(file([
        row({}),
        row({ NoticeId: "c".repeat(32), PostedDate: "2027-01-03 08:00:00", ResponseDeadLine: "2027-01-25T14:00:00-05:00" }),
        row({ NoticeId: "d".repeat(32), "Sol#": "W91234-27-Q-0008", ResponseDeadLine: "2026-12-30T14:00:00-05:00" }),
        row({ NoticeId: "e".repeat(32), "Sol#": "W91234-27-Q-0009", Type: "Award Notice" }),
        row({ NoticeId: "f".repeat(32), "Sol#": "RFI", Type: "Sources Sought", ResponseDeadLine: "", Description: "<p>Tell us about floor&nbsp;care &amp; waxing.</p>" }),
        row({ NoticeId: "0".repeat(32), "Sol#": "RFI", Type: "Special Notice", ResponseDeadLine: "", PostedDate: "2026-06-01 08:00:00" }),
      ]), 50),
      "v1", "2027-01-04T04:00:00Z", NOW,
    );
    const list = JSON.parse(gunzipSync(b.list).toString()) as NoticeList;
    const all = toIndex(list, NOW).all;
    expect(all.map((n) => n.id[0])).toEqual(["c", "f"]);
    expect(all[0]).toMatchObject({ title: "Janitorial services", agency: "Department of Defense", office: "Department of the Army", updates: 1, state: "NC", city: "Fayetteville", work: "services", due: "2027-01-25T14:00:00-05:00" });
    expect(all[1].preview).toBe("Tell us about floor care & waxing.");
    expect(b.places.get("c".repeat(32))![1]).toBeGreaterThan(200);
  });
  it("stops if SAM.gov changes its columns", async () => {
    await expect(buildList(cut(new TextEncoder().encode('"A","B"\n"1","2"\n'), 5), "v", "", NOW)).rejects.toThrow(/no longer has the column/);
  });
  it("cleans names, titles and markup", () => {
    expect(agencyName("VETERANS AFFAIRS, DEPARTMENT OF")).toBe("Department of Veterans Affairs");
    expect(agencyName("INTERIOR, DEPARTMENT OF THE")).toBe("Department of the Interior");
    expect(agencyName("DEFENSE INFORMATION SYSTEMS AGENCY (DISA)")).toBe("Defense Information Systems Agency (DISA)");
    expect(cleanTitle("7G21--Nurse call system")).toBe("Nurse call system");
    expect(plainText("A&rsquo;s <b>big</b><br/>list ********** end &#8211; now")).toBe("A’s big\nlist end – now");
    expect(plainText("Use <10 ppm and >5 psi")).toBe("Use <10 ppm and >5 psi");
  });
  it("tells products, services, construction and leases apart", () => {
    expect([workOf("7030", ""), workOf("D316", ""), workOf("Z2AA", ""), workOf("AR11", ""), workOf("X1AA", ""), workOf("", "236220"), workOf("", "")]).toEqual(["supplies", "services", "construction", "research", "lease", "construction", "unknown"]);
  });
  it("spots a plan to buy from one company, and not a clause title", () => {
    expect(soleSource("Background here. The Government intends to award a purchase order on a sole source basis to Acme Corp. Questions to Pat.")).toBe("The Government intends to award a purchase order on a sole source basis to Acme Corp.");
    expect(soleSource("FAR 52.219-27 Notice of Set-Aside for, or Sole-Source Award to, SDVOSB Concerns")).toBeNull();
    expect(soleSource("This is not a request for proposals. No contract will be awarded.")).toBeNull();
  });
  it("shows the due time as published and counts days", () => {
    expect(dueText("2027-01-20T14:00:00-05:00")).toBe("Jan 20, 2027, 2:00 PM (UTC−5)");
    expect(dueText("2027-01-20")).toBe("Jan 20, 2027");
    expect(dueText("")).toBe("No due date given");
    expect(daysLeft("2027-01-04", NOW)).toBe(0);
    expect(daysLeft("2027-01-03T10:00:00-05:00", NOW)).toBeLessThan(0);
  });
});

describe("fit", () => {
  it("checks size against the industry's own limit, not one number", () => {
    expect(industry("541513")).toMatchObject({ receipts: 37_000_000 });
    const p = Profile.parse({ small: "yes", receipts: 30_000_000, employees: 200 });
    expect(isSmall(p, "541513").answer).toBe("yes");
    expect(isSmall(p, "561720").answer).toBe("no"); // $22 million limit.
    expect(isSmall(p, "334111").answer).toBe("yes"); // 1,250 employees.
    expect(isSmall(Profile.parse({ small: "unsure" }), "541513").answer).toBe("unsure");
  });
  it("applies each set-aside", () => {
    expect(eligible(small, { setAside: "SBA", naics: "541513" }).level).toBe("good");
    expect(eligible(small, { setAside: "HZC", naics: "541513" }).level).toBe("stop");
    expect(eligible(emptyProfile(), { setAside: "HZC", naics: "541513" }).level).toBe("ask");
    expect(eligible(Profile.parse({ small: "yes", statuses: ["edwosb"] }), { setAside: "WOSB", naics: "541513" }).level).toBe("good");
    expect(eligible(Profile.parse({ small: "yes", statuses: ["wosb"] }), { setAside: "EDWOSB", naics: "541513" }).level).toBe("stop");
    expect(eligible(Profile.parse({ small: "yes", statuses: ["8a"] }), { setAside: "8AN", naics: "541513" }).level).toBe("bad");
    expect(eligible(Profile.parse({ receipts: 90_000_000, statuses: ["sdvosb"] }), { setAside: "SDVOSBC", naics: "541513" }).level).toBe("stop");
    expect(eligible(small, { setAside: "", naics: "541513" }).level).toBe("ask");
    expect(eligible(small, { setAside: "", naics: "541513", description: "NOTICE OF TOTAL SMALL BUSINESS SET-ASIDE (DEV 2026-O0037)" }).text).toContain("mentions one");
    expect(eligible(small, { setAside: "ZZZ", setAsideName: "New program", naics: "" })).toMatchObject({ level: "ask", text: expect.stringContaining("New program") });
  });
  it("gives reasons and a plain label", () => {
    const good = fit(small, notice(), NOW);
    expect(good.label).toBe("Strong fit");
    expect(good.reasons.every((r) => r.level === "good")).toBe(true);
    expect(fit(small, notice({ setAside: "8A" }), NOW).label).toBe("You can't bid as the prime");
    expect(fit(small, notice({ naics: "236220", state: "AK" }), NOW).label).toBe("Long shot");
    expect(fit(emptyProfile(), notice(), NOW).label).toBe("Not rated");
    expect(fit(small, notice({ sole: true }), NOW).score).toBeLessThan(good.score);
  });
});

describe("search", () => {
  const ns = [
    notice(),
    notice({ id: "2", number: "N0018927R0002", title: "Custodial services, Norfolk", naics: "561720", psc: "S201", posted: "2027-01-03T10:00", due: "2027-01-12T14:00:00-05:00", preview: "Clean buildings" }),
    notice({ id: "3", number: "SPE7M127T0003", title: "Valve assembly", naics: "332911", psc: "4820", state: "", setAside: "", agency: "Department of Defense" }),
    notice({ id: "4", number: "36C24627Q0004", title: "Industry day: service desk", kind: "sources", posted: "2027-01-01T10:00" }),
    notice({ id: "5", title: "Help desk for clinics", number: "36C24627Q0005", setAside: "8A", state: "TX" }),
  ];
  const index = toIndex(listOf(ns), NOW);
  const run = (q: Partial<Query>, p = emptyProfile(), i = index) => search(i, { ...EMPTY_QUERY, ...q }, p, NOW).hits.map((h) => h.n.id[0]);

  const toIndexWith = (n: Partial<Notice>, words: string) => ({ ...toIndex(listOf([...ns, notice(n)]), NOW), words: ["", "", "", "", "", words] });

  it("finds the other names offices use, and says so", () => {
    expect(run({ text: "janitorial" })).toEqual(["2"]);
    expect(search(index, { ...EMPTY_QUERY, text: "janitorial" }, emptyProfile(), NOW).also).toContain("custodial");
    expect(run({ text: '"janitorial"' })).toEqual([]);
    expect(run({ text: "service desk", stage: "all" }).sort()).toEqual(["4", "5", "a"]);
  });
  it("filters by stage, state, work, set-aside and what you can bid", () => {
    expect(run({}).sort()).toEqual(["2", "3", "5", "a"]);
    expect(run({ stage: "early" })).toEqual(["4"]);
    expect(run({ state: "TX" })).toEqual(["5"]);
    expect(search(index, { ...EMPTY_QUERY, state: "TX" }, emptyProfile(), NOW).noPlace).toBe(1);
    expect(run({ work: "supplies" })).toEqual(["3"]);
    expect(run({ setAside: "8a" })).toEqual(["5"]);
    expect(run({ mine: true, text: "help desk" }, small)).toEqual(["a"]);
    expect(run({ naics: ["5617"] })).toEqual(["2"]);
    expect(run({ since: "2027-01-02T10:00" })).toEqual(["2"]);
  });
  it("sorts, finds numbers with or without dashes, and reaches the full text", () => {
    expect(run({ sort: "due" })[0]).toBe("2");
    expect(run({ sort: "new" })[0]).toBe("2");
    expect(run({ text: "help desk" }, small)[0]).toBe("a");
    expect(run({ text: "47QTCA27Q0001" })).toEqual(["a"]);
    expect(run({ text: "servicenow" })).toEqual([]);
    const deep = { ...index, words: ["bomgar servicenow", "", "help desk item supporting", "", ""] };
    const loose = (text: string) => search(deep, { ...EMPTY_QUERY, text }, emptyProfile(), NOW).loose.map((h) => h.n.id[0]);
    expect([run({ text: "servicenow" }, emptyProfile(), deep), loose("servicenow")]).toEqual([[], ["a"]]);
    // A parts order whose clauses name a help desk is not help desk work, but one in the same industry may be.
    expect([run({ text: "help desk" }, emptyProfile(), deep).sort(), loose("help desk")]).toEqual([["5", "a"], ["3"]]);
    const parts = search(toIndexWith({ id: "6", title: "Hose", naics: "332911", preview: "" }, "item supporting"), { ...EMPTY_QUERY, text: "it support" }, emptyProfile(), NOW);
    expect([...parts.hits, ...parts.loose].map((h) => h.n.id[0])).not.toContain("6");
    expect(run({ text: "help desk" }, emptyProfile(), toIndexWith({ id: "6", title: "Network operations", naics: "541513", preview: "" }, "help desk"))).toContain("6");
  });
  it("drops what closed after the list was made", () => {
    expect(search(toIndex(listOf(ns), Date.parse("2027-01-13T00:00:00Z")), EMPTY_QUERY, emptyProfile(), Date.parse("2027-01-13T00:00:00Z")).hits.map((h) => h.n.id)).not.toContain("2");
  });
  it("keeps a search in the address", () => {
    const q: Query = { ...EMPTY_QUERY, text: 'help "tier 2"', naics: ["541513"], state: "VA", stage: "all", mine: true, sort: "due", setAside: "small", work: "services" };
    expect(fromParams(toParams(q))).toEqual(q);
    expect(fromParams(new URLSearchParams("stage=zzz&naics=abc,54&state=virginia"))).toEqual({ ...EMPTY_QUERY, naics: ["54"] });
    expect(toParams(EMPTY_QUERY).toString()).toBe("");
  });
  it("suggests industry codes from real notices", () => {
    expect(industriesFor(index, "help desk")[0]).toEqual({ code: "541513", count: 3 });
    expect(parseText("services").groups).toEqual([["services"]]);
  });
});

describe("deciding", () => {
  const o = fromNotice(detail());
  it("leans only after enough answers, and never past a hard stop", () => {
    expect(verdict(o, small, NOW).lean).toBe("early");
    const all = (a: "yes" | "no" | "partly") => ({ ...o, answers: Object.fromEntries(QUESTIONS.map((q) => [q.id, a])) });
    expect(verdict(all("yes"), small, NOW)).toMatchObject({ lean: "go", share: 1 });
    expect(verdict(all("partly"), small, NOW).lean).toBe("close");
    expect(verdict(all("no"), small, NOW).lean).toBe("pass");
    expect(verdict({ ...all("yes"), answers: { ...all("yes").answers, musts: "no" } }, small, NOW).lean).toBe("pass");
    expect(verdict({ ...all("yes"), facts: { ...o.facts, setAside: "HZC" } }, small, NOW).lean).toBe("blocked");
  });
  it("plans back from the due date, on weekdays, never before today", () => {
    const tasks = planFrom("2027-02-01T14:00:00-05:00", NOW);
    expect(tasks.at(-1)!.due).toBe("2027-01-29"); // The day before is a Sunday.
    for (const t of tasks) expect(isWorkday(t.due!)).toBe(true); // Skips Martin Luther King Jr. Day too.
    expect(planFrom("2027-01-20", Date.parse("2027-01-15T15:00:00Z")).map((t) => t.due)).toEqual(["2027-01-15", "2027-01-15", "2027-01-15", "2027-01-19", "2027-01-19", "2027-01-19", "2027-01-19"]);
    expect(planFrom("2027-01-05T10:00:00-05:00", NOW).every((t) => t.due! >= "2027-01-04")).toBe(true);
    expect(planFrom("", NOW).every((t) => t.due === null)).toBe(true);
  });
  it("knows the federal holidays, and the day off when one lands on a weekend", () => {
    expect([...federalHolidays(2026)].sort()).toEqual(["2026-01-01", "2026-01-19", "2026-02-16", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-10-12", "2026-11-11", "2026-11-26", "2026-12-25", "2027-01-01"]);
    expect([...federalHolidays(2027)]).toEqual(expect.arrayContaining(["2027-06-18", "2027-07-05", "2027-12-24", "2027-12-31"]));
  });
  it("moves open steps with the due date, and leaves finished and added ones", () => {
    const [first, ...rest] = planFrom("2027-02-01", NOW);
    const own = { id: "x", title: "Visit the site", due: "2027-01-12", done: false };
    const moved = replan([{ ...first, done: true }, ...rest, own], "2027-03-01", NOW);
    expect([moved[0].due, moved.at(-1)!.due]).toEqual([first.due, "2027-01-12"]);
    expect(moved.at(-2)!.due).toBe("2027-02-26");
  });
  it("keeps the first signature when nothing about the decision changed", () => {
    const decided = withLog(o, { ...o, decision: { go: true, why: "Fit", by: "", at: "" } }, "Dana", "2027-01-04T15:00:00Z");
    const later = withLog(decided, { ...decided, notes: "x", decision: { go: true, why: "Fit", by: "", at: "" } }, "Lee", "2027-01-05T15:00:00Z");
    expect(later.decision).toMatchObject({ by: "Dana", at: "2027-01-04T15:00:00Z" });
    expect(later.log).toHaveLength(1);
  });
  it("names one next step at each point", () => {
    const step = (x: Partial<Opportunity>, over: Partial<SavedOpportunity> = {}) => nextStep(saved({ ...o, ...x }, over), NOW);
    expect(step({}).text).toMatch(/Answer a few questions/);
    expect(step({ answers: { done: "yes", deliver: "yes", musts: "yes", know: "no" } }).text).toBe("Decide: bid or pass");
    expect(step({ stage: "bidding" }).text).toBe("Start the price");
    expect(step({ stage: "bidding" }, { bid: { id: "b", status: "draft", total: 0 } }).text).toBe("Finish the price");
    expect(step({ stage: "bidding" }, { bid: { id: "b", status: "approved", total: 9 } }).text).toMatch(/approved. Send/);
    expect(step({ stage: "bidding", quotes: [QuoteRow.parse({ id: "q", company: "Acme", dueBack: "2027-01-02" })] })).toMatchObject({ text: "Chase the quote from Acme", urgent: true });
    expect(step({ facts: { ...o.facts, due: "2027-01-02" } })).toMatchObject({ urgent: true, where: "decide" });
    expect(stageOf({ ...o, stage: "bidding" }, { id: "b", status: "won", total: 9 })).toBe("won");
    expect(byUrgency([saved({ ...o, facts: { ...o.facts, due: "2027-03-01" } }, { id: "late" }), saved(o, { id: "soon" })], NOW).map((s) => s.id)).toEqual(["soon", "late"]);
  });
  it("logs who decided, whatever name the page sent", () => {
    const next = withLog(o, { ...o, stage: "passed", decision: { go: false, why: "No past work", by: "Somebody Else", at: "x" }, log: [{ at: "x", by: "x", what: "forged" }] }, "Dana Cruz", "2027-01-04T15:00:00Z");
    expect(next.decision).toMatchObject({ by: "Dana Cruz", at: "2027-01-04T15:00:00Z" });
    expect(next.log).toEqual([{ at: "2027-01-04T15:00:00Z", by: "Dana Cruz", what: "Decided to pass: No past work" }]);
  });
  it("writes a calendar file other programs accept", () => {
    const ics = calendar({ ...o, facts: { ...o.facts, title: "Support, tier 1; tier 2 and a title that is long enough to need folding across lines" }, tasks: planFrom(o.facts.due, NOW) }, NOW);
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(ics).toContain("DTSTART:20270201T190000Z");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(8);
    expect(ics.replace(/\r\n /g, "")).toContain("SUMMARY:Offer due: Support\\, tier 1\\; tier 2");
  });
});

describe("quotes", () => {
  const o = fromNotice(detail({ psc: "7030", naics: "334111" }));
  const partner = { id: "p1", doc: Partner.parse({ company: "Acme Supply", email: "sales@acme.example", small: "yes", statuses: ["sdvosb"] }) };
  const q = QuoteRow.parse({ ...newQuote(o, partner, NOW), what: "Rugged laptop, model R7", quantity: 40, unit: "each", unitPrice: 1200, extra: 900, validUntil: "2027-06-30", origin: "Taiwan", leadDays: 30, status: "chosen" });

  it("asks for what a contracting officer will ask about, and keeps your numbers out", () => {
    const priced = { ...o, worth: 777_777, notes: "Our margin is thin", quotes: [{ ...q, unitPrice: 1111 }] };
    const r = requestFor({ ...q, unitPrice: 1111 }, priced, { name: "Dana", company: "First Co" }, false);
    expect(r.body).toContain("country each item is made in");
    expect(r.body).toContain("quantity 40 each");
    expect(r.body).not.toMatch(/777|1,?111|margin|47QTCA27Q0001|General Services/);
    expect(requestFor(q, o, { name: "", company: "" }, true).body).toContain("47QTCA27Q0001");
    expect(q.dueBack).toBe("2027-01-14");
  });
  it("adds up to the landed cost and warns about gaps", () => {
    expect(landed(q)).toBe(48_900);
    expect(quoteWarnings(q, o, NOW)).toEqual([]);
    expect(quoteWarnings({ ...q, validUntil: "2027-02-10", origin: "", leadDays: null }, o, NOW)).toHaveLength(3);
  });
  it("shares a status only when the set-aside asks for it", () => {
    expect([sharesStatus(partner.doc, "sdvosb"), sharesStatus(partner.doc, "small"), sharesStatus(partner.doc, "8a"), sharesStatus(partner.doc, "none"), sharesStatus(null, "small")]).toEqual([true, true, false, false, false]);
  });
  it("starts a bid with the notice's facts and the chosen quotes, once", () => {
    const withQ = { ...o, quotes: [q, { ...q, id: "q2", status: "received" as const }] };
    const bid = bidFrom(withQ, [partner]);
    expect(Bid.safeParse(bid).success).toBe(true);
    expect(bid.basics).toMatchObject({ title: "Help desk support", solicitation: "47QTCA27Q0001", dueDate: "2027-02-01", setAside: "small", work: "supplies", state: "VA", naics: "334111" });
    expect([bid.basics.kind, bidFrom({ ...o, facts: { ...o.facts, kind: "sources" } }, []).basics.kind]).toEqual(["firm", "rough"]);
    expect(bid.costs).toHaveLength(1);
    expect(bid.costs[0]).toMatchObject({ amounts: { p0: 48_900 }, quoteId: q.id, title: "Rugged laptop, model R7" });
    expect(bid.costs[0].basis).toContain("40 each at $1,200.00, plus $900.00");
    expect(calculate(bid).total.price).toBeGreaterThan(48_900);
    expect(newQuotes(bid, withQ)).toEqual([]);
    expect(withQuotes(bid, withQ, [partner])).toBe(bid);
  });
  it("repeats a yearly subcontract in every period and marks a similar company", () => {
    const services = bidFrom(fromNotice(detail()), []);
    const line = costFrom(services, { ...q, kind: "subcontract", every: "year", quantity: 1, extra: 0, unitPrice: 60_000 }, partner.doc);
    expect(Object.values(line.amounts)).toEqual([60_000, 60_000, 60_000, 60_000, 60_000]);
    expect(line.similarlySituated).toBe(true);
  });
  it("reads bids saved before quotes existed", () => {
    const old = JSON.parse(JSON.stringify(bidFrom({ ...o, quotes: [q] }, [partner]))) as { costs: Array<Record<string, unknown>> };
    delete old.costs[0].quoteId;
    expect(Bid.parse(old).costs[0].quoteId).toBeNull();
  });
});

describe("watching SAM.gov", () => {
  const facts = factsFrom(detail());
  it("reports what changed, from an amendment with a new id", () => {
    const index = toIndex(listOf([notice({ id: "9".repeat(32), posted: "2027-01-03T09:00", due: "2027-02-08T14:00:00-05:00", setAside: "8A" })]), NOW);
    expect(changed(index, facts)!.changes.map((c) => [c.what, c.big])).toEqual([["Due", true], ["Who can bid", true]]);
    expect(changed(toIndex(listOf([notice()]), NOW), facts)).toBeNull();
    expect(changed(toIndex(listOf([notice({ posted: "2027-01-03T09:00" })]), NOW), facts)!.changes[0].what).toBe("New version posted");
    expect(changed(toIndex(listOf([]), NOW), facts)).toBeNull();
    expect([gone(toIndex(listOf([]), NOW), facts, NOW), gone(toIndex(listOf([notice()]), NOW), facts, NOW), gone(toIndex(listOf([]), NOW), { ...facts, due: "2027-01-04" }, NOW)]).toEqual([true, false, false]);
  });
  it("suggests the notice that may replace a running contract", () => {
    const award = { id: "CONT_AWD_X", number: "GS35F0001X", company: "Old Holder Inc", amount: 4e6, start: "2023-01-01", end: "2027-09-30", agency: "General Services Administration", office: "Federal Acquisition Service", about: "National help desk support for regional users. More text", naics: "541513", naicsName: "", state: "VA" };
    const o = fromAward(award, NOW);
    expect(o).toMatchObject({ source: "award", worth: null, holder: { company: "Old Holder Inc" } });
    expect(o.tasks.at(-1)!.due! < "2027-06-15").toBe(true);
    const index = toIndex(listOf([notice(), notice({ id: "7", title: "Roof repair", number: "47PB0027R0001", naics: "238160" })]), NOW);
    expect(followOns(index, o).map((n) => n.id[0])).toEqual(["a"]);
    expect(followOns({ ...index, words: ["", "gs35f0001x"] }, o).map((n) => n.id[0])).toContain("7");
  });
  it("looks up past awards by phrase", () => {
    const p = keyPhrases("DHS Network Operations Security Center (NOSC) Network, Cloud, and Cyber Services 2.0");
    expect(p).toEqual(expect.arrayContaining(["nosc", "network operations security center"]));
    expect(p).not.toContain("cyber");
    expect(likeness("Grounds maintenance at Gibson cemetery", "Ft Sill cemetery grounds maintenance services")).toBeGreaterThan(0.5);
    expect(likeness("Valve assembly", "Janitorial services")).toBe(0);
  });
});
