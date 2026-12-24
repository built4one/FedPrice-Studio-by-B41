import { cents } from "./money";
import type { Amounts, Bid, Clin, CostLine, IndirectRates, LaborLine, LineCell, LineResult, Period, Result } from "./types";

const KEYS = ["hours", "pay", "fringe", "overhead", "subs", "travel", "materials", "other", "handling", "ga", "cost", "profit", "price"] as const;

export const zero = (): Amounts => ({ hours: 0, pay: 0, fringe: 0, overhead: 0, subs: 0, travel: 0, materials: 0, other: 0, handling: 0, ga: 0, cost: 0, profit: 0, price: 0 });
function add(into: Amounts, x: Amounts): void {
  for (const k of KEYS) into[k] += x[k];
}

/** Months of work before each period starts. */
export function monthsBefore(periods: Period[]): number[] {
  let t = 0;
  return periods.map((p) => {
    const start = t;
    t += p.months;
    return start;
  });
}

/**
 * Pay growth in each period. Raises land once a year, on the contract anniversary, so a period that
 * crosses an anniversary gets the month-weighted average. A 52.217-8 extension keeps the last period's rates.
 */
export function growthByPeriod(periods: Period[], escalation: number): number[] {
  const starts = monthsBefore(periods);
  const out: number[] = [];
  periods.forEach((p, i) => {
    if (p.kind === "extension" && i > 0) {
      out.push(out[i - 1]);
      return;
    }
    let total = 0;
    let left = p.months;
    let at = starts[i];
    while (left > 1e-9) {
      const step = Math.min(left, 12 - (at % 12));
      total += step * (1 + escalation) ** Math.floor(at / 12 + 1e-9);
      at += step;
      left -= step;
    }
    out.push(total / p.months);
  });
  return out;
}

/** Positions under a wage determination are not raised: FAR 52.222-43 adjusts the price later, and forbids pricing that risk in now. */
export const growthFor = (line: { covered?: unknown }, growth: number) => (line.covered ? 1 : growth);

const HANDLED = new Set<CostLine["kind"]>(["material", "equipment", "software", "subcontract"]);
export const isHandled = (kind: CostLine["kind"]) => HANDLED.has(kind);

export function overheadRate(line: LaborLine, r: IndirectRates): number {
  return line.site === "government" ? r.overheadGovernment : r.overheadCompany;
}

/** Fixed-price and T&M schedules must tie: rounded rate times hours. Cost-type prices are the cost itself plus any fee. */
const isCostType = (clin: Clin) => clin.type === "cost" || clin.type === "passthrough";

/** Profit on a non-labor line. Under time-and-materials the Government pays no profit on materials or travel (FAR 52.232-7(b)(7)). */
export function profitRateFor(line: CostLine, clin: Clin, terms: Bid["terms"]): number {
  if (line.fixedByGovernment || clin.type === "tm" || clin.type === "passthrough") return 0;
  return line.kind === "subcontract" ? terms.profitSubs : terms.profitCosts;
}

export function laborProfitRate(line: LaborLine, clin: Clin, terms: Bid["terms"]): number {
  if (clin.type === "passthrough") return 0;
  return line.who === "employee" ? terms.profitLabor : terms.profitSubs;
}

function finish(a: Amounts, profitRate: number, clin: Clin, hours: number, growth: number): LineCell {
  a.cost = a.pay + a.fringe + a.overhead + a.subs + a.travel + a.materials + a.other + a.handling + a.ga;
  const exact = a.cost * (1 + profitRate);
  let rate: number | null = null;
  if (hours > 0) {
    rate = cents(exact / hours);
    a.price = isCostType(clin) ? cents(exact) : cents(rate * hours);
  } else {
    a.price = cents(exact);
  }
  a.profit = a.price - a.cost;
  return { ...a, growth, rate };
}

export function laborCell(line: LaborLine, clin: Clin, period: Period, growth: number, bid: Pick<Bid, "rates" | "terms">): LineCell {
  const { rates: r, terms } = bid;
  const a = zero();
  const hours = line.hours[period.id] ?? 0;
  const g = growthFor(line, growth);
  a.hours = hours;
  const base = line.pay * g * hours;
  if (line.who === "employee") {
    a.pay = base;
    a.fringe = line.covered ? line.covered.healthWelfare * hours + base * r.coveredPayroll : base * r.fringe;
    a.overhead = (a.pay + a.fringe) * overheadRate(line, r);
    a.ga = (a.pay + a.fringe + a.overhead) * r.ga;
    return finish(a, laborProfitRate(line, clin, terms), clin, hours, g);
  }
  a.subs = base;
  a.handling = base * r.handling;
  a.ga = r.gaBase === "total_cost" ? (a.subs + a.handling) * r.ga : 0;
  return finish(a, laborProfitRate(line, clin, terms), clin, hours, g);
}

export function costCell(line: CostLine, clin: Clin, period: Period, growth: number, bid: Pick<Bid, "rates" | "terms">): LineCell {
  const { rates: r, terms } = bid;
  const a = zero();
  const g = line.escalate && !line.fixedByGovernment ? growth : 1;
  const base = (line.amounts[period.id] ?? 0) * g;
  const bucket = line.kind === "subcontract" ? "subs" : line.kind === "travel" ? "travel" : line.kind === "other" ? "other" : "materials";
  a[bucket] = base;
  if (!line.fixedByGovernment) {
    const handled = isHandled(line.kind);
    a.handling = handled ? base * r.handling : 0;
    a.ga = r.gaBase === "total_cost" || !handled ? (base + a.handling) * r.ga : 0;
  }
  return finish(a, profitRateFor(line, clin, terms), clin, 0, g);
}

export function calculate(bid: Bid): Result {
  const growth = growthByPeriod(bid.periods, bid.terms.escalation);
  const clins = new Map(bid.clins.map((c) => [c.id, c]));
  const result: Result = {
    lines: [],
    periods: Object.fromEntries(bid.periods.map((p) => [p.id, zero()])),
    clins: Object.fromEntries(bid.clins.map((c) => [c.id, { periods: Object.fromEntries(bid.periods.map((p) => [p.id, zero()])), total: zero() }])),
    total: zero(),
    wrap: null,
    profitRate: 0,
  };
  let employeePrice = 0;
  const run = (line: LaborLine | CostLine, kind: "labor" | "cost") => {
    // A line whose CLIN was removed falls back to the first one, so it never drops out of the total.
    const clin = clins.get(line.clinId) ?? bid.clins[0];
    const out: LineResult = { id: line.id, kind, clinId: clin.id, title: line.title, periods: {}, total: zero() };
    bid.periods.forEach((p, i) => {
      const cell = kind === "labor" ? laborCell(line as LaborLine, clin, p, growth[i], bid) : costCell(line as CostLine, clin, p, growth[i], bid);
      out.periods[p.id] = cell;
      for (const t of [out.total, result.periods[p.id], result.clins[clin.id].periods[p.id], result.clins[clin.id].total, result.total]) add(t, cell);
      if (kind === "labor" && (line as LaborLine).who === "employee") employeePrice += cell.price;
    });
    result.lines.push(out);
  };
  for (const l of bid.labor) run(l, "labor");
  for (const c of bid.costs) run(c, "cost");
  result.wrap = result.total.pay > 0 ? employeePrice / result.total.pay : null;
  result.profitRate = result.total.cost > 0 ? result.total.profit / result.total.cost : 0;
  return result;
}
