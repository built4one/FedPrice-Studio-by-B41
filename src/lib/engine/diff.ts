import { calculate } from "./calculate";
import { cents } from "./money";
import type { Bid, CostLine, IndirectRates, LaborLine } from "./types";

export interface Change {
  label: string;
  detail: string;
  /** Change in total price caused by this step. All steps add up to the full difference. */
  effect: number;
}

const pct = (n: number) => `${cents(n * 100)}%`;
const usd = (n: number) => `$${cents(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const total = (o: Record<string, number>, periods: Bid["periods"]) => periods.reduce((t, p) => t + (o[p.id] ?? 0), 0);
const num = (n: number) => Math.round(n).toLocaleString("en-US");
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const RATE_NAMES: Partial<Record<keyof IndirectRates, string>> = { fringe: "Fringe rate", overheadCompany: "Overhead rate, your site", overheadGovernment: "Overhead rate, Government site", ga: "G&A rate", handling: "Material and subcontract handling", coveredPayroll: "Payroll costs on covered workers" };
const TERM_NAMES: Partial<Record<keyof Bid["terms"], string>> = { escalation: "Yearly pay growth", profitLabor: "Profit on labor", profitSubs: "Profit on subcontractors", profitCosts: "Profit on other costs" };

/** Walks from one version to the other one change at a time and prices each step, so the list explains the whole difference. */
export function explainChange(from: Bid, to: Bid): Change[] {
  const changes: Change[] = [];
  let at = from;
  let price = calculate(at).total.price;
  const step = (label: string, detail: string, next: Bid) => {
    const p = calculate(next).total.price;
    const effect = cents(p - price);
    if (effect !== 0) changes.push({ label, detail, effect });
    at = next;
    price = p;
  };

  if (!same(from.periods, to.periods)) step("Contract periods", `${from.periods.length} to ${to.periods.length} periods, or their lengths changed`, { ...at, periods: to.periods });
  if (!same(from.clins, to.clins)) step("Line items (CLINs)", "Line items or their pricing types changed", { ...at, clins: to.clins });
  for (const [k, name] of Object.entries(RATE_NAMES) as Array<["fringe", string]>) if (at.rates[k] !== to.rates[k]) step(name, `${pct(at.rates[k])} to ${pct(to.rates[k])}`, { ...at, rates: { ...at.rates, [k]: to.rates[k] } });
  if (at.rates.gaBase !== to.rates.gaBase) step("G&A base", to.rates.gaBase === "value_added" ? "Now leaves out materials and subcontracts" : "Now covers every cost", { ...at, rates: { ...at.rates, gaBase: to.rates.gaBase } });
  for (const [k, name] of Object.entries(TERM_NAMES) as Array<["escalation", string]>) if (at.terms[k] !== to.terms[k]) step(name, `${pct(at.terms[k])} to ${pct(to.terms[k])}`, { ...at, terms: { ...at.terms, [k]: to.terms[k] } });

  const swapLabor = (l: LaborLine): Bid => ({ ...at, labor: at.labor.map((x) => (x.id === l.id ? l : x)) });
  const swapCost = (l: CostLine): Bid => ({ ...at, costs: at.costs.map((x) => (x.id === l.id ? l : x)) });
  for (const l of from.labor) if (!to.labor.some((x) => x.id === l.id)) step(l.title || "Role", "Removed", { ...at, labor: at.labor.filter((x) => x.id !== l.id) });
  for (const l of to.labor) {
    const before = at.labor.find((x) => x.id === l.id);
    if (!before) {
      step(l.title || "Role", `Added at ${num(total(l.hours, to.periods))} hours`, { ...at, labor: [...at.labor, l] });
      continue;
    }
    if (before.pay !== l.pay) step(l.title, `Hourly pay ${usd(before.pay)} to ${usd(l.pay)}`, swapLabor({ ...before, pay: l.pay }));
    if (!same(before.hours, l.hours)) step(l.title, `Hours ${num(total(before.hours, to.periods))} to ${num(total(l.hours, to.periods))}`, swapLabor({ ...before, pay: l.pay, hours: l.hours }));
    if (!same({ ...before, pay: l.pay, hours: l.hours }, l)) step(l.title, "Work site, wage rules or who does the work changed", swapLabor(l));
  }
  for (const c of from.costs) if (!to.costs.some((x) => x.id === c.id)) step(c.title || "Cost", "Removed", { ...at, costs: at.costs.filter((x) => x.id !== c.id) });
  for (const c of to.costs) {
    const before = at.costs.find((x) => x.id === c.id);
    if (!before) step(c.title || "Cost", `Added at ${usd(total(c.amounts, to.periods))}`, { ...at, costs: [...at.costs, c] });
    else if (!same(before, c)) step(c.title, same(before.amounts, c.amounts) ? "Treatment changed" : `Amount ${usd(total(before.amounts, to.periods))} to ${usd(total(c.amounts, to.periods))}`, swapCost(c));
  }
  return changes.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
}
