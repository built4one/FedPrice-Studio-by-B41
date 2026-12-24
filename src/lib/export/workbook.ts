import ExcelJS from "exceljs";
import { calculate, growthByPeriod, isHandled, laborProfitRate, monthsBefore, profitRateFor } from "../engine/calculate";
import { ORIGIN } from "../engine/explain";
import { tripCost } from "../engine/new-bid";
import { cents } from "../engine/money";
import type { Amounts, Bid, CostLine, LaborLine, LineCell, Period, Result } from "../engine/types";
import { TYPES, showDate } from "../reader/proposal";

/**
 * full: the whole cost build-up with live formulas, for the contracting officer or your own files.
 * prices: hours, billing rates and prices only. Safe to send to a prime, because pay and indirect rates are not in the file at all.
 */
export type WorkbookKind = "full" | "prices";

const C = { ink: "FF16222C", soft: "FF53616C", line: "FFDBDFD8", head: "FF08453A", band: "FFE6F0EC", input: "FF1F4FBF", white: "FFFFFFFF" };
const USD = '"$"#,##0.00;[Red]-"$"#,##0.00';
const HOURS = "#,##0";
const PCT = "0.00%";
const KIND: Record<CostLine["kind"], string> = { travel: "Travel", material: "Materials", equipment: "Equipment", software: "Software", subcontract: "Subcontract", other: "Other" };

const col = (n: number): string => (n > 26 ? col(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(65 + ((n - 1) % 26));
const f = (formula: string, result: number): ExcelJS.CellFormulaValue => ({ formula, result }) as ExcelJS.CellFormulaValue;

export function clinLabels(bid: Bid): Record<string, string> {
  const seen = new Map<string, number>();
  return Object.fromEntries(bid.clins.map((c) => {
    const n = (seen.get(c.number) ?? 0) + 1;
    seen.set(c.number, n);
    return [c.id, n > 1 ? `${c.number} (${n})` : c.number];
  }));
}

function sheet(wb: ExcelJS.Workbook, name: string, title: string, note: string, widths: number[], frozen: { x?: number; y: number }): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: frozen.x ?? 0, ySplit: frozen.y, showGridLines: false }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } } });
  ws.headerFooter.oddFooter = "&L&A&RPage &P of &N";
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.getCell("A1").value = title;
  ws.getCell("A1").font = { name: "Calibri", bold: true, size: 14, color: { argb: C.ink } };
  ws.getCell("A2").value = note;
  ws.getCell("A2").font = { name: "Calibri", color: { argb: C.soft } };
  return ws;
}
function header(ws: ExcelJS.Worksheet, row: number, labels: string[]) {
  labels.forEach((l, i) => {
    const c = ws.getCell(row, i + 1);
    c.value = l;
    c.font = { name: "Calibri", bold: true, color: { argb: C.white } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.head } };
    c.alignment = { wrapText: true, vertical: "middle", horizontal: i > 0 && /\$|hours|rate|price|cost|%|total|months|growth/i.test(l) ? "right" : "left" };
  });
  ws.getRow(row).height = 32;
}
function put(ws: ExcelJS.Worksheet, row: number, column: number, value: ExcelJS.CellValue, format?: string, style: "input" | "total" | "plain" = "plain") {
  const c = ws.getCell(row, column);
  c.value = value;
  c.font = { name: "Calibri", color: { argb: C.ink } };
  if (format) c.numFmt = format;
  c.border = { bottom: { style: "hair", color: { argb: C.line } } };
  if (style === "input") c.font = { name: "Calibri", color: { argb: C.input } };
  if (style === "total") {
    c.font = { name: "Calibri", bold: true, color: { argb: C.ink } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.band } };
  }
  return c;
}
const wrap = (c: ExcelJS.Cell) => {
  c.alignment = { wrapText: true, vertical: "top" };
  return c;
};

const describe = (bid: Bid) => {
  const b = bid.basics;
  return [b.solicitation, b.agency, b.dueDate ? `due ${showDate(b.dueDate)}` : ""].filter(Boolean).join(", ") || "FedPrice";
};

/** Growth as a formula of the yearly rate, matching growthByPeriod month for month. */
function growthFormula(periods: Period[], i: number, firstRow: number): string {
  const p = periods[i];
  if (p.kind === "extension" && i > 0) return `D${firstRow + i - 1}`;
  const parts: string[] = [];
  let at = monthsBefore(periods)[i];
  let left = p.months;
  while (left > 1e-9) {
    const step = Math.min(left, 12 - (at % 12));
    parts.push(`${step}*(1+Pay_growth)^${Math.floor(at / 12 + 1e-9)}`);
    at += step;
    left -= step;
  }
  return parts.length === 1 ? parts[0].replace(/^[\d.]+\*/, "") : `(${parts.join("+")})/${p.months}`;
}

export function createWorkbook(bid: Bid, kind: WorkbookKind, result: Result = calculate(bid)): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FedPrice";
  wb.title = bid.basics.title;
  wb.calcProperties.fullCalcOnLoad = true;
  if (kind === "full") full(wb, bid, result);
  else pricesOnly(wb, bid, result);
  return wb;
}

function schedule(ws: ExcelJS.Worksheet, bid: Bid, r: Result, cell: (clin: string, period: string, i: number) => ExcelJS.CellValue) {
  const labels = clinLabels(bid);
  const top = 4;
  header(ws, top, ["CLIN", "Description", "How it is paid", ...bid.periods.map((p) => `${p.name} (${p.months} months) $`), "Total $"]);
  bid.clins.forEach((c, i) => {
    const row = top + 1 + i;
    put(ws, row, 1, labels[c.id]);
    wrap(put(ws, row, 2, c.title));
    put(ws, row, 3, TYPES[c.type]);
    bid.periods.forEach((p, j) => put(ws, row, 4 + j, cell(c.id, p.id, i), USD));
    const last = 3 + bid.periods.length;
    put(ws, row, last + 1, f(`SUM(D${row}:${col(last)}${row})`, r.clins[c.id].total.price), USD, "total");
  });
  const end = top + 1 + bid.clins.length;
  for (let k = 1; k <= 3; k++) put(ws, end, k, k === 1 ? "Total" : "", undefined, "total");
  [...bid.periods.map((p) => r.periods[p.id].price), r.total.price].forEach((v, j) => put(ws, end, 4 + j, f(`SUM(${col(4 + j)}${top + 1}:${col(4 + j)}${end - 1})`, v), USD, "total"));
  if (bid.basics.kind === "rough") {
    const total = `${col(4 + bid.periods.length)}${end}`;
    put(ws, end + 2, 1, "Rough estimate for planning. This is not an offer.").font = { name: "Calibri", bold: true };
    put(ws, end + 3, 1, "Likely low");
    put(ws, end + 3, 4, f(`${total}*(1-${bid.basics.roughSpread})`, r.total.price * (1 - bid.basics.roughSpread)), USD);
    put(ws, end + 4, 1, "Likely high");
    put(ws, end + 4, 4, f(`${total}*(1+${bid.basics.roughSpread})`, r.total.price * (1 + bid.basics.roughSpread)), USD);
  }
}

function assumptions(wb: ExcelJS.Workbook, bid: Bid) {
  const ws = sheet(wb, "Basis and assumptions", "Basis of estimate and assumptions", "How each number was estimated, and what the price depends on", [38, 110], { y: 4 });
  header(ws, 4, ["Item", "Basis"]);
  let row = 5;
  for (const l of [...bid.labor, ...bid.costs]) if (l.basis.trim()) {
    wrap(put(ws, row, 1, l.title));
    wrap(put(ws, row++, 2, l.basis));
  }
  bid.assumptions.filter((a) => a.trim()).forEach((a, i) => {
    wrap(put(ws, row, 1, `Assumption ${i + 1}`));
    wrap(put(ws, row++, 2, a));
  });
}

function full(wb: ExcelJS.Workbook, bid: Bid, r: Result) {
  const n = bid.periods.length;
  const labels = clinLabels(bid);
  const sub = describe(bid);
  const growth = growthByPeriod(bid.periods, bid.terms.escalation);
  const of = new Map(r.lines.map((l) => [l.id, l]));
  const clinOf = (id: string) => bid.clins.find((c) => c.id === id) ?? bid.clins[0];

  // Sheets are created in reading order, then filled.
  const price = sheet(wb, "Price schedule", bid.basics.title || "Price schedule", sub, [10, 40, 20, ...bid.periods.map(() => 18), 19], { x: 2, y: 4 });
  const covered = bid.labor.some((l) => l.covered);
  const head = covered ? 7 : 6;
  const labor = sheet(wb, "Labor", "Labor", "Blue numbers are inputs. Change one and every price follows.", [10, 36, 15, 14, 12, ...(covered ? [14] : []), 26, ...bid.periods.flatMap(() => [11, 12, 16]), 11, 17], { x: 2, y: 4 });
  const costs = sheet(wb, "Other costs", "Other costs", "Blue numbers are what each item costs you, before markups", [10, 42, 14, ...bid.periods.flatMap(() => [15, 15]), 16], { x: 2, y: 4 });
  const rates = sheet(wb, "Rates", "Rates and factors", `${bid.rates.name}. ${bid.rates.origin === "approved" ? "Approved by the Government" : bid.rates.origin === "estimate" ? "Company estimate" : "PLACEHOLDER: replace before submitting"}`, [44, 14, 14, 14, 60], { y: 4 });
  const build = sheet(wb, "Build-up", "Cost build-up", "Every line in every period, from pay to price. Each block is one CLIN in one period.", [10, 34, 18, 13, 11, 13, 10, ...Array(11).fill(14), 10, 12, 15, 14], { x: 3, y: 4 });
  const elements = sheet(wb, "Cost elements", "Cost elements by period", "The same total, split by kind of cost", [44, ...bid.periods.map(() => 18), 19, 11], { y: 4 });

  // Rates
  header(rates, 4, ["Rate", "%", "", "", "What it is applied to"]);
  const R = bid.rates;
  const T = bid.terms;
  const inputs: Array<[string, string, number, string]> = [
    ["Fringe", "Fringe", R.fringe, "Pay"],
    ["Overhead, company site", "Overhead_company", R.overheadCompany, "Pay and fringe"],
    ["Overhead, Government site", "Overhead_government", R.overheadGovernment, "Pay and fringe"],
    ["Material and subcontract handling", "Handling", R.handling, "Materials, equipment, software and subcontractors"],
    ["General and administrative (G&A)", "G_and_A", R.ga, R.gaBase === "total_cost" ? "All costs" : "All costs except materials and subcontractors"],
    ["Payroll costs on covered workers", "Covered_payroll", R.coveredPayroll, "Pay of workers under a wage determination, on top of health and welfare"],
    ["Yearly pay growth", "Pay_growth", T.escalation, "Pay and quotes, on each contract anniversary"],
    ["Profit on labor", "Profit_labor", T.profitLabor, "Cost of your own people"],
    ["Profit on subcontractors", "Profit_subs", T.profitSubs, "Cost of subcontractors"],
    ["Profit on other costs", "Profit_costs", T.profitCosts, "Travel, materials and other costs, where profit is allowed"],
  ];
  inputs.forEach(([name, id, value, base], i) => {
    put(rates, 5 + i, 1, name);
    put(rates, 5 + i, 2, value, PCT, "input");
    put(rates, 5 + i, 5, base);
    wb.definedNames.add(`Rates!$B$${5 + i}`, id);
  });
  const g0 = 5 + inputs.length + 2;
  header(rates, g0 - 1, ["Period", "Kind", "Months", "Growth", ""]);
  bid.periods.forEach((p, i) => {
    put(rates, g0 + i, 1, p.name);
    put(rates, g0 + i, 2, p.kind);
    put(rates, g0 + i, 3, p.months, "0.##");
    put(rates, g0 + i, 4, f(growthFormula(bid.periods, i, g0), growth[i]), "0.000000");
  });

  // Labor inputs
  header(labor, 4, ["CLIN", "Role", "Who", "Where", "Pay or quote per hour $", ...(covered ? ["Health and welfare per hour $"] : []), "Source of pay", ...bid.periods.flatMap((p) => [`${p.name} hours`, `${p.name} rate $`, `${p.name} price $`]), "Total hours", "Total price $"]);
  const laborRow = new Map(bid.labor.map((l, i) => [l.id, 5 + i]));
  const costRow = new Map(bid.costs.map((c, i) => [c.id, 5 + i]));
  const hoursCell = (l: LaborLine, i: number) => `Labor!$${col(head + 1 + i * 3)}$${laborRow.get(l.id)}`;
  const amountCell = (c: CostLine, i: number) => `'Other costs'!$${col(4 + i * 2)}$${costRow.get(c.id)}`;

  // Build-up
  const COLS = ["CLIN", "Line", "Period", "How it is paid", "Hours", "Pay or cost $", "Growth", "Pay $", "Fringe $", "Overhead $", "Subcontractors $", "Travel $", "Materials $", "Other $", "Handling $", "G&A $", "Total cost $", "Profit $", "Profit %", "Rate per hour $", "Price $", "Price if exact $"];
  header(build, 4, COLS);
  const MONEY: Array<[number, keyof Amounts]> = [[8, "pay"], [9, "fringe"], [10, "overhead"], [11, "subs"], [12, "travel"], [13, "materials"], [14, "other"], [15, "handling"], [16, "ga"], [17, "cost"], [18, "profit"], [21, "price"]];
  const rateAt = new Map<string, string>();
  const priceAt = new Map<string, string>();
  const subtotal = new Map<string, number>();
  let row = 5;
  for (const clin of bid.clins) for (const [i, p] of bid.periods.entries()) {
    const first = row;
    const growthCell = `Rates!$D$${g0 + i}`;
    const write = (line: LaborLine | CostLine, cell: LineCell, base: string, own: Partial<Record<number, string>>, profit: { value: number; formula: string }, isLabor: boolean, grows: boolean) => {
      put(build, row, 1, labels[clin.id]);
      put(build, row, 2, line.title);
      put(build, row, 3, p.name);
      put(build, row, 4, TYPES[clin.type]);
      if (isLabor) put(build, row, 5, f(hoursCell(line as LaborLine, i), cell.hours), HOURS);
      else put(build, row, 5, "");
      put(build, row, 6, f(base, isLabor ? (line as LaborLine).pay : ((line as CostLine).amounts[p.id] ?? 0)), USD);
      put(build, row, 7, grows ? f(growthCell, cell.growth) : 1, "0.0000");
      for (const [column, key] of MONEY) {
        if (column >= 17) continue;
        put(build, row, column, own[column] ? f(own[column]!, cell[key]) : 0, USD);
      }
      put(build, row, 17, f(`SUM(H${row}:P${row})`, cell.cost), USD);
      put(build, row, 19, profit.value === 0 && !/^[A-Z]/.test(profit.formula) ? 0 : f(profit.formula, profit.value), PCT);
      put(build, row, 22, f(`Q${row}*(1+S${row})`, cell.cost * (1 + profit.value)), "#,##0.0000");
      const costType = clin.type === "cost" || clin.type === "passthrough";
      if (isLabor) {
        put(build, row, 20, f(`IF(E${row}>0,ROUND(V${row}/E${row},2),0)`, cell.rate ?? 0), USD);
        put(build, row, 21, f(costType ? `ROUND(V${row},2)` : `ROUND(T${row}*E${row},2)`, cell.price), USD);
      } else {
        put(build, row, 20, "");
        put(build, row, 21, f(`ROUND(V${row},2)`, cell.price), USD);
      }
      put(build, row, 18, f(`U${row}-Q${row}`, cell.profit), USD);
      rateAt.set(`${line.id}|${p.id}`, `'Build-up'!$T$${row}`);
      priceAt.set(`${line.id}|${p.id}`, `'Build-up'!$U$${row}`);
      row++;
    };
    for (const l of bid.labor.filter((x) => clinOf(x.clinId).id === clin.id)) {
      const cell = of.get(l.id)!.periods[p.id];
      const pay = `F${row}*G${row}*E${row}`;
      const profitRate = laborProfitRate(l, clin, T);
      const own: Partial<Record<number, string>> =
        l.who === "employee"
          ? {
              8: pay,
              9: l.covered ? `Labor!$F$${laborRow.get(l.id)}*E${row}+H${row}*Covered_payroll` : `H${row}*Fringe`,
              10: `(H${row}+I${row})*${l.site === "government" ? "Overhead_government" : "Overhead_company"}`,
              16: `(H${row}+I${row}+J${row})*G_and_A`,
            }
          : { 11: pay, 15: `K${row}*Handling`, ...(R.gaBase === "total_cost" ? { 16: `(K${row}+O${row})*G_and_A` } : {}) };
      write(l, cell, `Labor!$E$${laborRow.get(l.id)}`, own, { value: profitRate, formula: clin.type === "passthrough" ? "0" : l.who === "employee" ? "Profit_labor" : "Profit_subs" }, true, !l.covered);
    }
    for (const c of bid.costs.filter((x) => clinOf(x.clinId).id === clin.id)) {
      const cell = of.get(c.id)!.periods[p.id];
      const column = c.kind === "subcontract" ? 11 : c.kind === "travel" ? 12 : c.kind === "other" ? 14 : 13;
      const at = `${col(column)}${row}`;
      const handled = isHandled(c.kind);
      const own: Partial<Record<number, string>> = { [column]: `F${row}*G${row}` };
      if (!c.fixedByGovernment) {
        if (handled) own[15] = `${at}*Handling`;
        if (R.gaBase === "total_cost" || !handled) own[16] = `(${at}+O${row})*G_and_A`;
      }
      const none = c.fixedByGovernment || clin.type === "tm" || clin.type === "passthrough";
      write(c, cell, amountCell(c, i), own, { value: profitRateFor(c, clin, T), formula: none ? "0" : c.kind === "subcontract" ? "Profit_subs" : "Profit_costs" }, false, c.escalate && !c.fixedByGovernment);
    }
    const totals = r.clins[clin.id].periods[p.id];
    for (let k = 1; k <= 22; k++) put(build, row, k, k === 1 ? labels[clin.id] : k === 2 ? "Subtotal" : k === 3 ? p.name : "", undefined, "total");
    put(build, row, 5, row > first ? f(`SUM(E${first}:E${row - 1})`, totals.hours) : 0, HOURS, "total");
    for (const [column, key] of MONEY) put(build, row, column, row > first ? f(`SUM(${col(column)}${first}:${col(column)}${row - 1})`, totals[key]) : 0, USD, "total");
    subtotal.set(`${clin.id}|${p.id}`, row);
    row += 1;
  }

  // Labor and cost tables read their prices back from the build-up.
  bid.labor.forEach((l) => {
    const at = laborRow.get(l.id)!;
    const out = of.get(l.id)!;
    put(labor, at, 1, labels[clinOf(l.clinId).id]);
    put(labor, at, 2, l.title);
    put(labor, at, 3, l.who === "employee" ? "Employee" : l.company || "Subcontractor");
    put(labor, at, 4, l.site === "government" ? "Government" : "Company");
    put(labor, at, 5, l.pay, USD, "input");
    if (covered) put(labor, at, 6, l.covered ? l.covered.healthWelfare : "", USD, "input");
    put(labor, at, head, ORIGIN[l.payOrigin]);
    bid.periods.forEach((p, i) => {
      const c0 = head + 1 + i * 3;
      put(labor, at, c0, l.hours[p.id] ?? 0, HOURS, "input");
      put(labor, at, c0 + 1, f(rateAt.get(`${l.id}|${p.id}`)!, out.periods[p.id].rate ?? 0), USD);
      put(labor, at, c0 + 2, f(priceAt.get(`${l.id}|${p.id}`)!, out.periods[p.id].price), USD);
    });
    const pick = (offset: number) => bid.periods.map((_, i) => `${col(head + 1 + i * 3 + offset)}${at}`).join("+");
    put(labor, at, head + 1 + n * 3, f(pick(0), out.total.hours), HOURS, "total");
    put(labor, at, head + 2 + n * 3, f(pick(2), out.total.price), USD, "total");
  });
  header(costs, 4, ["CLIN", "Item", "Kind", ...bid.periods.flatMap((p) => [`${p.name} cost $`, `${p.name} price $`]), "Total price $"]);
  const trips = bid.costs.filter((c) => c.trip);
  const tripRow = new Map(trips.map((c, i) => [c.id, 5 + i]));
  bid.costs.forEach((c) => {
    const at = costRow.get(c.id)!;
    const out = of.get(c.id)!;
    put(costs, at, 1, labels[clinOf(c.clinId).id]);
    put(costs, at, 2, c.title);
    put(costs, at, 3, KIND[c.kind]);
    bid.periods.forEach((p, i) => {
      const amount = c.amounts[p.id] ?? 0;
      // A trip that still matches its worksheet stays linked to it.
      const linked = c.trip && cents((tripCost(c.trip) * p.months) / 12) === amount;
      put(costs, at, 4 + i * 2, linked ? f(`ROUND(Travel!$L$${tripRow.get(c.id)}*${p.months}/12,2)`, amount) : amount, USD, linked ? "plain" : "input");
      put(costs, at, 5 + i * 2, f(priceAt.get(`${c.id}|${p.id}`)!, out.periods[p.id].price), USD);
    });
    put(costs, at, 4 + n * 2, f(bid.periods.map((_, i) => `${col(5 + i * 2)}${at}`).join("+"), out.total.price), USD, "total");
  });

  schedule(price, bid, r, (clin, period) => f(`'Build-up'!$U$${subtotal.get(`${clin}|${period}`)}`, r.clins[clin].periods[period].price));

  // Cost elements
  header(elements, 4, ["Kind of cost", ...bid.periods.map((p) => `${p.name} $`), "Total $", "% of price"]);
  const rows: Array<[string, number, keyof Amounts]> = [["Pay to employees", 8, "pay"], ["Fringe", 9, "fringe"], ["Overhead", 10, "overhead"], ["Subcontractors", 11, "subs"], ["Travel", 12, "travel"], ["Materials, equipment and software", 13, "materials"], ["Other", 14, "other"], ["Material and subcontract handling", 15, "handling"], ["General and administrative (G&A)", 16, "ga"], ["Total cost", 17, "cost"], ["Profit", 18, "profit"], ["Total price", 21, "price"]];
  rows.forEach(([name, column, key], k) => {
    const at = 5 + k;
    const style = key === "cost" || key === "price" ? "total" : "plain";
    put(elements, at, 1, name, undefined, style);
    bid.periods.forEach((p, i) => put(elements, at, 2 + i, f(bid.clins.map((c) => `'Build-up'!$${col(column)}$${subtotal.get(`${c.id}|${p.id}`)}`).join("+"), r.periods[p.id][key]), USD, style));
    put(elements, at, 2 + n, f(`SUM(B${at}:${col(1 + n)}${at})`, r.total[key]), USD, "total");
    put(elements, at, 3 + n, f(`IF($${col(2 + n)}$${5 + rows.length - 1}=0,0,${col(2 + n)}${at}/$${col(2 + n)}$${5 + rows.length - 1})`, r.total.price ? r.total[key] / r.total.price : 0), "0.0%", style);
  });

  if (trips.length) {
    const ws = sheet(wb, "Travel", "Travel", "One year of trips. Meals are paid at 75% on the first and last day (Federal Travel Regulation 301-11.101).", [36, 24, 9, 9, 9, 13, 13, 14, 13, 12, 14, 16], { x: 1, y: 4 });
    header(ws, 4, ["Item", "Place", "Trips", "People", "Nights", "Airfare $", "Ground $", "Lodging rate a night $", "Meals rate a day $", "Meal days", "Cost per person $", "Cost a year $"]);
    trips.forEach((c) => {
      const t = c.trip!;
      const at = tripRow.get(c.id)!;
      const days = t.nights > 0 ? t.nights + 0.5 : 0.75;
      put(ws, at, 1, c.title);
      put(ws, at, 2, [t.city, t.state].filter(Boolean).join(", "));
      [t.trips, t.people, t.nights].forEach((v, i) => put(ws, at, 3 + i, v, "0.##", "input"));
      [t.airfare, t.ground, t.lodging, t.meals].forEach((v, i) => put(ws, at, 6 + i, v, USD, "input"));
      put(ws, at, 10, f(`IF(E${at}>0,E${at}-1+2*0.75,0.75)`, days), "0.00");
      const person = t.airfare + t.ground + t.lodging * t.nights + t.meals * days;
      put(ws, at, 11, f(`F${at}+G${at}+H${at}*E${at}+I${at}*J${at}`, person), USD);
      put(ws, at, 12, f(`ROUND(C${at}*D${at}*K${at},2)`, tripCost(t)), USD, "total");
    });
  }
  assumptions(wb, bid);
}

function pricesOnly(wb: ExcelJS.Workbook, bid: Bid, r: Result) {
  const n = bid.periods.length;
  const labels = clinLabels(bid);
  const price = sheet(wb, "Price schedule", bid.basics.title || "Price schedule", describe(bid), [10, 40, 20, ...bid.periods.map(() => 18), 19], { x: 2, y: 4 });
  const labor = sheet(wb, "Labor rates", "Labor categories, hours and billing rates", "Rates include all costs and profit", [10, 38, ...bid.periods.flatMap(() => [11, 12, 16]), 11, 17], { x: 2, y: 4 });
  const other = sheet(wb, "Other prices", "Travel, materials and subcontracts", "Prices include all markups", [10, 46, 16, ...bid.periods.map(() => 17), 17], { x: 2, y: 4 });
  const cells = new Map<string, string[]>();
  const track = (clin: string, period: string, ref: string) => cells.set(`${clin}|${period}`, [...(cells.get(`${clin}|${period}`) ?? []), ref]);

  header(labor, 4, ["CLIN", "Labor category", ...bid.periods.flatMap((p) => [`${p.name} hours`, `${p.name} rate $`, `${p.name} price $`]), "Total hours", "Total price $"]);
  r.lines.filter((l) => l.kind === "labor").forEach((l, k) => {
    const at = 5 + k;
    const type = bid.clins.find((c) => c.id === l.clinId)!.type;
    put(labor, at, 1, labels[l.clinId]);
    put(labor, at, 2, l.title);
    bid.periods.forEach((p, i) => {
      const c0 = 3 + i * 3;
      const x = l.periods[p.id];
      put(labor, at, c0, x.hours, HOURS);
      put(labor, at, c0 + 1, x.rate ?? 0, USD);
      // On cost-type items the price is the estimated cost itself, not rate times hours, so it is written as a value.
      put(labor, at, c0 + 2, type === "cost" || type === "passthrough" ? x.price : f(`ROUND(${col(c0)}${at}*${col(c0 + 1)}${at},2)`, x.price), USD);
      track(l.clinId, p.id, `'Labor rates'!$${col(c0 + 2)}$${at}`);
    });
    const pick = (offset: number) => bid.periods.map((_, i) => `${col(3 + i * 3 + offset)}${at}`).join("+");
    put(labor, at, 3 + n * 3, f(pick(0), l.total.hours), HOURS, "total");
    put(labor, at, 4 + n * 3, f(pick(2), l.total.price), USD, "total");
  });
  header(other, 4, ["CLIN", "Item", "Kind", ...bid.periods.map((p) => `${p.name} $`), "Total $"]);
  r.lines.filter((l) => l.kind === "cost").forEach((l, k) => {
    const at = 5 + k;
    put(other, at, 1, labels[l.clinId]);
    put(other, at, 2, l.title);
    put(other, at, 3, KIND[bid.costs.find((c) => c.id === l.id)!.kind]);
    bid.periods.forEach((p, i) => {
      put(other, at, 4 + i, l.periods[p.id].price, USD);
      track(l.clinId, p.id, `'Other prices'!$${col(4 + i)}$${at}`);
    });
    put(other, at, 4 + n, f(`SUM(D${at}:${col(3 + n)}${at})`, l.total.price), USD, "total");
  });
  schedule(price, bid, r, (clin, period) => {
    const refs = cells.get(`${clin}|${period}`);
    return refs ? f(refs.join("+"), r.clins[clin].periods[period].price) : 0;
  });
  const ws = sheet(wb, "Assumptions", "Assumptions", "What this price depends on", [120], { y: 3 });
  bid.assumptions.filter((a) => a.trim()).forEach((a, i) => wrap(put(ws, 4 + i, 1, a)));
}
