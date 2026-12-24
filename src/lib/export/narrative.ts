import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { calculate } from "../engine/calculate";
import type { Bid } from "../engine/types";
import { showDate, TYPES } from "../reader/proposal";
import { PAY_GROWTH_SOURCE, WAGE_SOURCE } from "../reference/wages";
import { clinLabels } from "./workbook";

const INK = "16222C";
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${(Math.round(n * 10000) / 100).toLocaleString("en-US")}%`;

const p = (text: string, over: { bold?: boolean; italics?: boolean } = {}) => new Paragraph({ spacing: { after: 140, line: 276 }, children: [new TextRun({ text, ...over })] });
const h = (text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_1) => new Paragraph({ heading: level, keepNext: true, spacing: { before: level === HeadingLevel.HEADING_1 ? 320 : 200, after: 120 }, children: [new TextRun(text)] });
const bullet = (text: string) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 80 }, children: [new TextRun(text)] });

function table(head: string[], rows: string[][], widths: number[], totals = false): Table {
  const total = widths.reduce((a, b) => a + b, 0);
  const line = { style: BorderStyle.SINGLE, size: 4, color: "C9CFC8" };
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const cell = (text: string, i: number, kind: "head" | "body" | "total") =>
    new TableCell({
      width: { size: widths[i], type: WidthType.DXA },
      margins: { top: 60, bottom: 60, left: 90, right: 90 },
      borders: { top: none, left: none, right: none, bottom: line },
      shading: kind === "head" ? { type: ShadingType.CLEAR, fill: "08453A", color: "auto" } : kind === "total" ? { type: ShadingType.CLEAR, fill: "E6F0EC", color: "auto" } : undefined,
      children: [new Paragraph({ alignment: i > 0 && /^[$\d−-]|^$/.test(rows[0]?.[i] ?? "") ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [new TextRun({ text, size: 18, bold: kind !== "body", color: kind === "head" ? "FFFFFF" : INK })] })],
    });
  return new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: head.map((t, i) => cell(t, i, "head")) }),
      ...rows.map((r, k) => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, i, totals && k === rows.length - 1 ? "total" : "body")) })),
    ],
  });
}

/** The written half of a price volume, built from what is in the bid. costs adds the indirect rates; leave it out for a prime. */
export function createNarrative(bid: Bid, costs: boolean): Document {
  const r = calculate(bid);
  const b = bid.basics;
  const labels = clinLabels(bid);
  const W = 9360;
  const out: Array<Paragraph | Table> = [];
  const rough = b.kind === "rough";
  out.push(new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 60 }, children: [new TextRun(rough ? "Rough Order of Magnitude Estimate" : "Price Narrative")] }));
  out.push(p(b.title, { bold: true }));
  const facts = [b.solicitation && `Solicitation ${b.solicitation}`, b.agency, b.dueDate && `Offers due ${showDate(b.dueDate)}`].filter(Boolean).join(". ");
  if (facts) out.push(p(`${facts}.`));

  out.push(h("1. Price summary"));
  if (rough) out.push(p(`This is an estimate for planning. It is not an offer and does not bind either party. The likely range is ${usd(r.total.price * (1 - b.roughSpread))} to ${usd(r.total.price * (1 + b.roughSpread))}.`));
  const options = bid.periods.filter((x) => x.kind === "option").length;
  const extension = bid.periods.some((x) => x.kind === "extension");
  out.push(p(`The total ${rough ? "estimate" : "evaluated price"} is ${usd(r.total.price)} for the base period${options ? ` and ${options} option ${options === 1 ? "period" : "periods"}` : ""}${extension ? ", including the extension under FAR 52.217-8" : ""}.`));
  out.push(table(["Period", "Months", "Price"], [...bid.periods.map((x) => [x.name, String(x.months), usd(r.periods[x.id].price)]), ["Total", String(bid.periods.reduce((t, x) => t + x.months, 0)), usd(r.total.price)]], [4760, 1800, 2800], true));
  out.push(h("Price by line item", HeadingLevel.HEADING_2));
  out.push(table(["CLIN", "Description", "How it is paid", "Price"], bid.clins.map((c) => [labels[c.id], c.title, TYPES[c.type], usd(r.clins[c.id].total.price)]), [1300, 3860, 2100, 2100]));

  if (bid.labor.length) {
    out.push(h("2. Labor"));
    const own = bid.labor.some((l) => l.who === "employee");
    out.push(p(`Hours were estimated for each role from the work described in the solicitation.${own ? ` Billing rates include pay, benefits, overhead, general and administrative cost${r.total.profit > 0 ? " and profit" : ""}.` : ""}${bid.terms.escalation > 0 && bid.periods.length > 1 ? ` Rates grow ${pct(bid.terms.escalation)} on each contract anniversary${bid.labor.some((l) => l.covered) ? ", except for positions under a wage determination, which carry no growth in line with FAR 52.222-43" : ""}.` : ""}`));
    const first = bid.periods[0];
    out.push(table(["Labor category", "CLIN", `${first.name} hours`, `${first.name} rate`, "Total price"], bid.labor.map((l) => {
      const x = r.lines.find((y) => y.id === l.id)!;
      return [l.title, labels[x.clinId], x.periods[first.id].hours.toLocaleString("en-US"), usd(x.periods[first.id].rate ?? 0), usd(x.total.price)];
    }), [3560, 1100, 1500, 1400, 1800]));
    const based = bid.labor.filter((l) => l.basis.trim());
    if (based.length) {
      out.push(h("Basis of the hours", HeadingLevel.HEADING_2));
      for (const l of based) out.push(new Paragraph({ spacing: { after: 120, line: 276 }, children: [new TextRun({ text: `${l.title}. `, bold: true }), new TextRun(l.basis.trim())] }));
    }
  }

  let n = bid.labor.length ? 3 : 2;
  if (bid.costs.length) {
    out.push(h(`${n++}. Travel, materials and subcontracts`));
    out.push(table(["Item", "CLIN", "Total price"], bid.costs.map((c) => {
      const x = r.lines.find((y) => y.id === c.id)!;
      return [c.title, labels[x.clinId], usd(x.total.price)];
    }), [5860, 1500, 2000]));
    const based = bid.costs.filter((c) => c.basis.trim());
    if (based.length) out.push(p(""));
    for (const c of based) out.push(new Paragraph({ spacing: { after: 120, line: 276 }, children: [new TextRun({ text: `${c.title}. `, bold: true }), new TextRun(c.basis.trim())] }));
    if (bid.costs.some((c) => c.fixedByGovernment)) out.push(p("Amounts the Government set for all offerors are included with nothing added to them."));
    const tm = bid.costs.some((c) => bid.clins.find((x) => x.id === c.clinId)?.type === "tm");
    if (tm) out.push(p("Travel and materials on time-and-materials line items carry no profit, as FAR 52.232-7(b)(7) requires."));
  }

  if (costs) {
    out.push(h(`${n++}. Indirect rates and profit`));
    out.push(p(`These rates are ${bid.rates.origin === "approved" ? "approved by the Government" : bid.rates.origin === "estimate" ? "the company's own estimate for the period of performance" : "PLACEHOLDERS and must be replaced before this document is sent"}.`));
    const used = {
      company: bid.labor.some((l) => l.who === "employee" && l.site === "company"),
      government: bid.labor.some((l) => l.who === "employee" && l.site === "government"),
    };
    out.push(table(["Rate", "Percent", "Applied to"], [
      ["Fringe", pct(bid.rates.fringe), "Pay"],
      ...(used.company ? [["Overhead, company site", pct(bid.rates.overheadCompany), "Pay and fringe"]] : []),
      ...(used.government ? [["Overhead, Government site", pct(bid.rates.overheadGovernment), "Pay and fringe"]] : []),
      ...(bid.rates.handling > 0 ? [["Material and subcontract handling", pct(bid.rates.handling), "Materials and subcontractors"]] : []),
      ["General and administrative", pct(bid.rates.ga), bid.rates.gaBase === "total_cost" ? "All costs" : "All costs except materials and subcontractors"],
      ["Profit, overall", pct(r.profitRate), "Total cost"],
    ], [4000, 1560, 3800]));
  }

  const sources: string[] = [];
  if (bid.labor.some((l) => l.payOrigin === "bls")) sources.push(WAGE_SOURCE);
  if (bid.terms.escalation > 0 && bid.periods.length > 1) sources.push(`${PAY_GROWTH_SOURCE}, for yearly growth`);
  if (bid.costs.some((c) => c.trip?.fiscalYear)) sources.push("GSA per diem rates, for lodging and meals");
  if (sources.length) {
    out.push(h(`${n++}. Outside sources`));
    sources.forEach((s) => out.push(bullet(s)));
  }

  const assumptions = bid.assumptions.filter((a) => a.trim());
  if (assumptions.length) {
    out.push(h(`${n++}. Assumptions`));
    assumptions.forEach((a) => out.push(bullet(a)));
  }

  const asked = bid.requirements.filter((q) => q.status !== "not_applicable");
  if (asked.length) {
    out.push(h(`${n++}. Where each pricing instruction is met`));
    out.push(table(["Instruction", "Where it is in the solicitation", "Status"], asked.map((q) => [q.text, q.source ? `${q.source.doc}, page ${q.source.page}` : "Added by us", q.status === "done" ? "Met" : "OPEN: finish or remove this row"]), [5160, 2300, 1900]));
  }

  return new Document({
    creator: "FedPrice",
    title: rough ? "Rough estimate" : "Price narrative",
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22, color: INK } },
        title: { run: { font: "Calibri", size: 40, bold: true, color: INK } },
        heading1: { run: { font: "Calibri", size: 28, bold: true, color: "08453A" } },
        heading2: { run: { font: "Calibri", size: 24, bold: true, color: INK } },
      },
    },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ size: 18, children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES] })] })] }) },
      children: out,
    }],
  });
}

export const narrativeBlob = (bid: Bid, costs: boolean): Promise<Blob> => Packer.toBlob(createNarrative(bid, costs));
export const narrativeBuffer = (bid: Bid, costs: boolean): Promise<Buffer> => Packer.toBuffer(createNarrative(bid, costs));
