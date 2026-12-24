import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { calculate } from "@/lib/engine/calculate";
import { emptyBid } from "@/lib/engine/new-bid";
import { Bid } from "@/lib/engine/types";
import { expandArchives, readFile, readRows } from "@/lib/documents/extract";
import type { SourcePage } from "@/lib/documents/types";
import { AiReading, checkReading } from "@/lib/reader/ai";
import { applyItems, propose } from "@/lib/reader/proposal";
import { scan, toDate } from "@/lib/reader/scan";
import { selectPages } from "@/lib/reader/select";
import { SAMPLE_PAGES } from "@/lib/sample-solicitation";

const page = (doc: string, n: string, text: string): SourcePage => ({ doc, page: n, text });
const RFQ: SourcePage[] = [
  page("RFQ.docx", "1", `REQUEST FOR QUOTATION 99TEST-26-Q-0042
Issued by: Imaginary Bureau, Office of Buying. This is made up.
Quotations are due by 2:00 p.m. Eastern Time on October 30, 2026.
This acquisition is set aside 100 percent for small business. The NAICS code is 541519 with a size standard of $34 million.
The Government will award a single firm-fixed-price task order.
The period of performance is a 12-month base period followed by two 12-month option periods.
Work will be performed at Bureau offices in Charleston, West Virginia.
CLIN | Description | Period | Type
0001 | Help Desk Support | Base Period | Firm-Fixed-Price
0002 | Travel | Base Period | Cost Reimbursable, Not to Exceed
1001 | Help Desk Support | Option Period 1 | Firm-Fixed-Price
2001 | Help Desk Support | Option Period 2 | Firm-Fixed-Price
For evaluation purposes, offerors shall include a travel plug of $25,000 for the base period.
2026 was a busy year for the bureau.
The option to extend services under FAR 52.217-8 will be evaluated.
SECTION L - INSTRUCTIONS
Offerors shall complete Attachment 2, Pricing Template, without altering its structure.
Award will be made to the lowest price technically acceptable quotation.`),
  page("Attachment 2.xlsx", "Labor", `1: Labor Category | Base Period Hours | Option 1 Hours | Option 2 Hours | Hourly Rate
2: Desk Analyst | 1920 | 1920 | 1920
3: Senior Desk Analyst | 19,200 | 19200 | 19200
4: Total | 21120 | 21120 | 21120`),
];
const AMENDMENT = page("Amendment-0001.pdf", "1", `AMENDMENT 0001 TO RFQ 99TEST-26-Q-0042
The quotation due date is extended to November 6, 2026 at 2:00 p.m. Eastern Time.
Senior Desk Analyst base period hours are revised from 19,200 to 17,280.
All other terms and conditions remain unchanged.`);

describe("reading a solicitation without AI", () => {
  it("finds the facts in the sample", () => {
    const s = scan(SAMPLE_PAGES);
    expect(s.solicitation?.value).toBe("SAMPLE-27-Q-0100");
    expect(s.dueDate?.value).toBe("2027-03-12");
    expect(s.startDate?.value).toBe("2027-06-01");
    expect(s.naics?.value).toBe("541513");
    expect(s.state?.value).toBe("VA");
    expect(s.setAside?.value).toBe("small");
    expect(s.evaluation?.value).toBe("tradeoff");
    expect(s.type?.value).toBe("ffp");
    expect(s.periods?.value.map((p) => p.months)).toEqual([12, 12, 12, 12, 12, 6]);
    expect(s.clins.map((c) => c.value.number)).toEqual(["0001", "0002"]);
    expect(s.clauses.map((c) => c.key)).toEqual(expect.arrayContaining(["extend-services", "extend-term", "evaluate-options", "subcontract-limit", "professional-pay", "funds-available", "unbalanced"]));
    expect(s.requirements.length).toBeGreaterThanOrEqual(3);
  });

  it("quotes only words that are really on the cited page", () => {
    const s = scan([...RFQ, AMENDMENT]);
    const pages = [...RFQ, AMENDMENT];
    const quotes = [s.solicitation, s.dueDate, s.naics, s.state, s.setAside, s.evaluation, s.type, s.periods, ...s.clins, ...s.requirements, ...s.hours, ...s.plugs, ...s.changes].filter((x) => x !== null).map((x) => x.source).concat(s.clauses.map((c) => c.source));
    expect(quotes.length).toBeGreaterThan(15);
    for (const q of quotes) expect(pages.find((p) => p.doc === q.doc && p.page === q.page)?.text).toContain(q.quote);
  });

  it("reads line item tables, hours tables and set amounts, and lets the amendment win", () => {
    const s = scan([...RFQ, AMENDMENT]);
    expect(s.dueDate?.value).toBe("2026-11-06");
    expect(s.state?.value).toBe("WV");
    expect(s.evaluation?.value).toBe("lowest_price");
    expect(s.clins.map((c) => [c.value.number, c.value.title, c.value.type])).toEqual([["0001", "Help Desk Support", "ffp"], ["0002", "Travel", "passthrough"]]);
    expect(s.hours.map((h) => [h.value.title, ...h.value.hours])).toEqual([["Desk Analyst", 1920, 1920, 1920], ["Senior Desk Analyst", 17280, 19200, 19200]]);
    expect(s.plugs.map((p) => [p.value.kind, p.value.amount, p.value.baseOnly])).toEqual([["travel", 25000, true]]);
    expect(s.changes).toHaveLength(2);
  });

  it("reads the same facts from the sample PDF, where lines wrap", async () => {
    const pdf = await readFile({ name: "Sample solicitation.pdf", bytes: new Uint8Array(readFileSync("public/sample-solicitation.pdf")) });
    expect(pdf.status).toBe("read");
    expect(scan(pdf.pages)).toEqual(scan(SAMPLE_PAGES));
  });

  it("does not invent facts from unrelated text", () => {
    const s = scan([page("memo.txt", "1", "Lunch is at noon on March 3, 2027. The team in Ohio sold 4000 units for $25,000.")]);
    expect([s.solicitation, s.dueDate, s.startDate, s.naics, s.state, s.setAside, s.periods, s.type, s.evaluation].every((x) => x === null)).toBe(true);
    expect([...s.clins, ...s.clauses, ...s.requirements, ...s.hours, ...s.plugs, ...s.changes]).toHaveLength(0);
  });

  it("reads positions the contractor must provide, and ignores things that are not people or not the contractor's job", () => {
    const read = (text: string) => scan([page("SOW.docx", "2", text)]).staff.map((x) => x.value);
    expect(read("The contractor shall provide two (2) full-time network engineers to support operations. The Contractor shall provide an on-site, part-time quality control inspector.")).toEqual([
      { title: "Network engineer", people: 2, fullTime: true, onSite: false },
      { title: "Quality control inspector", people: null, fullTime: false, onSite: true },
    ]);
    expect(read("The contractor shall provide a project management plan. The contractor shall provide 3 copies of the report to the project manager. The Government will provide a contracting officer's representative. The contractor shall provide a monthly status report.")).toEqual([]);
    expect(scan(SAMPLE_PAGES).staff.map((x) => x.value)).toEqual([{ title: "Project manager", people: 1, fullTime: true, onSite: true }]);
  });

  it("reads the usual date styles and refuses impossible ones", () => {
    expect(["March 12, 2027", "12 Mar 2027", "03/12/2027", "2027-03-12", "Sept. 5, 2027"].map(toDate)).toEqual(["2027-03-12", "2027-03-12", "2027-03-12", "2027-03-12", "2027-09-05"]);
    expect(toDate("February 31, 2027")).toBeNull();
  });
});

describe("turning findings into a bid", () => {
  it("prices the published hours and changes nothing that was not accepted", () => {
    const bid = emptyBid("New bid");
    const items = propose(bid, scan([...RFQ, AMENDMENT]));
    expect(applyItems(bid, [])).toEqual(bid);
    const next = applyItems(bid, items.filter((i) => i.accept));
    expect(() => Bid.parse(next)).not.toThrow();
    expect(next.periods).toHaveLength(4);
    expect(next.clins.map((c) => c.title)).toEqual(["Help Desk Support", "Travel"]);
    expect(next.labor.map((l) => next.periods.map((p) => l.hours[p.id]))).toEqual([[1920, 1920, 1920, 960], [17280, 19200, 19200, 9600]]);
    const r = calculate(next);
    // The Government's travel amount passes through untouched.
    expect(r.clins[next.clins[1].id].total.price).toBe(25000);
    expect(r.total.price).toBeGreaterThan(1_000_000);
  });

  it("shows an amendment as a change to the bid already built, and keeps the pay that was entered", () => {
    let bid = emptyBid("New bid");
    bid = applyItems(bid, propose(bid, scan(RFQ)).filter((i) => i.accept));
    bid = { ...bid, labor: bid.labor.map((l) => ({ ...l, pay: 33, payOrigin: "yours" as const })) };
    const items = propose(bid, scan([...RFQ, AMENDMENT]));
    expect(items.find((i) => i.id === "basic-dueDate")).toMatchObject({ current: "October 30, 2026", value: "November 6, 2026", accept: true });
    expect(items.find((i) => i.id === "periods")?.accept).toBe(false);
    const next = applyItems(bid, items.filter((i) => i.accept));
    expect(next.labor).toHaveLength(2);
    expect(next.labor[1]).toMatchObject({ pay: 33, payOrigin: "yours" });
    expect(next.labor[1].hours.p0).toBe(17280);
    expect(next.costs).toHaveLength(1);
  });

  it("marks AI findings whose words are not in the files, and leaves them unticked", () => {
    const source = (quote: string) => ({ doc: "Sample solicitation.pdf", page: "9", quote });
    const reading = AiReading.parse({
      summary: "A service desk.",
      roles: [
        { title: "Project manager", people: 1, hoursPerYear: null, site: "government", covered: false, stated: true, reason: "Named in 3.3.", source: source("The contractor shall provide a full-time on-site project manager.") },
        { title: "Astronaut", people: 2, hoursPerYear: null, site: "government", covered: false, stated: true, reason: "Invented.", source: source("The contractor shall provide two astronauts at all times.") },
      ],
      trips: [{ city: "Huntsville", state: "AL", tripsPerYear: 4, people: 2, nights: 3, source: source("The contractor shall make four trips a year to field offices in Huntsville, Alabama.") }],
      purchases: [], instructions: [], questions: [],
    });
    const checked = checkReading(reading, SAMPLE_PAGES);
    expect(checked.roles.map((r) => r.source.verified)).toEqual([true, false]);
    expect(checked.roles[0].source.page).toBe("3");
    const bid = emptyBid("New bid");
    const items = propose(bid, scan(SAMPLE_PAGES), checked);
    expect(items.find((i) => i.label === "Astronaut")?.accept).toBe(false);
    const next = applyItems(bid, items.filter((i) => i.accept));
    expect(next.labor.map((l) => l.title)).toEqual(["Project manager"]);
    expect(next.costs[0]).toMatchObject({ kind: "travel", clinId: next.clins[1].id });
    expect(next.costs[0].trip).toMatchObject({ city: "Huntsville", trips: 4, people: 2, nights: 3 });
  });

  it("keeps pricing pages when a package is longer than the reading budget", () => {
    const filler = Array.from({ length: 60 }, (_, i) => page("Clauses.pdf", String(i + 1), `52.203-${i} Clause text. ${"boilerplate words ".repeat(300)}${i}`));
    const s = selectPages([...filler, ...SAMPLE_PAGES], 60_000);
    expect(s.text.length).toBeLessThan(63_000);
    expect(s.text).toContain("1,900 tickets a month");
    expect(s.skipped.length).toBeGreaterThan(0);
  });
});

describe("opening files", () => {
  it("reads Excel, text and nested ZIP files, and explains the ones it can't", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Labor").addRows([["Labor Category", "Base Period Hours"], ["Analyst", 1880]]);
    const xlsx = new Uint8Array(await wb.xlsx.writeBuffer());
    const files = expandArchives([{ name: "all.zip", bytes: zipSync({ "in.zip": zipSync({ "Labor.xlsx": xlsx }), "sow.txt": strToU8("Statement of work"), "old.doc": strToU8("x"), "a.pdf": strToU8("not a pdf") }) }]);
    const read = await Promise.all(files.map(readFile));
    expect(Object.fromEntries(read.map((r) => [r.name, r.status]))).toEqual({ "Labor.xlsx": "read", "sow.txt": "read", "old.doc": "unreadable", "a.pdf": "unreadable" });
    expect(scan(read.flatMap((r) => r.pages)).hours[0].value).toMatchObject({ title: "Analyst", hours: [1880] });
    expect(await readRows({ name: "Labor.xlsx", bytes: xlsx })).toEqual([["Labor Category", "Base Period Hours"], ["Analyst", "1880"]]);
    expect(await readRows({ name: "b.csv", bytes: strToU8('Rent,"$1,200.00"\nPay,5') })).toEqual([["Rent", "$1,200.00"], ["Pay", "5"]]);
  });
});

it("keeps a title the person typed unless they choose the solicitation's", () => {
  const title = (typed: string) => propose(emptyBid(typed), scan(SAMPLE_PAGES)).find((i) => i.id === "basic-title")!;
  expect(title("Our rebid").accept).toBe(false);
  expect(title("New bid").accept).toBe(true);
});
