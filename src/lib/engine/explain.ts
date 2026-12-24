import { growthByPeriod, isHandled, laborProfitRate, overheadRate, profitRateFor } from "./calculate";
import type { Bid, Origin, Result } from "./types";

export interface Step {
  label: string;
  detail: string;
  value: number;
  format: "usd" | "hourly" | "hours" | "percent";
  /** start and result are shown stronger than the additions between them. */
  role: "start" | "add" | "result";
}

export interface Receipt {
  title: string;
  period: string;
  steps: Step[];
  basis: string;
}

export const ORIGIN: Record<Origin, string> = {
  yours: "You entered this",
  bls: "Bureau of Labor Statistics wage estimate",
  solicitation: "From the solicitation",
  placeholder: "Placeholder. Replace it before you submit",
};
const pct = (n: number) => `${(Math.round(n * 10000) / 100).toLocaleString("en-US")}%`;

/** The full trail for one number: every step from pay to price, in the order it is calculated. */
export function receipt(bid: Bid, result: Result, lineId: string, periodId: string): Receipt | null {
  const out = result.lines.find((l) => l.id === lineId);
  const index = bid.periods.findIndex((p) => p.id === periodId);
  if (!out || index < 0) return null;
  const cell = out.periods[periodId];
  const clin = bid.clins.find((c) => c.id === out.clinId) ?? bid.clins[0];
  const growth = growthByPeriod(bid.periods, bid.terms.escalation)[index];
  const r = bid.rates;
  const steps: Step[] = [];
  const add = (label: string, detail: string, value: number, role: Step["role"] = "add", format: Step["format"] = "usd") => {
    if (role !== "add" || Math.abs(value) >= 0.00005) steps.push({ label, detail, value, format, role });
  };

  const labor = bid.labor.find((l) => l.id === lineId);
  if (labor) {
    const h = cell.hours || 1;
    const per = "hourly";
    if (labor.who === "employee") {
      add("Hourly pay", ORIGIN[labor.payOrigin], labor.pay, "start", per);
      add("Pay growth", labor.covered ? "None. FAR 52.222-43 adjusts these wages after award" : `${pct(bid.terms.escalation)} a year to reach this period`, labor.pay * (cell.growth - 1), "add", per);
      add("Fringe", labor.covered ? `$${labor.covered.healthWelfare.toFixed(2)} health and welfare plus ${pct(r.coveredPayroll)} payroll costs` : `${pct(r.fringe)} of pay: taxes, health plan, paid leave`, cell.fringe / h, "add", per);
      add("Overhead", `${pct(overheadRate(labor, r))} of pay and fringe, ${labor.site === "government" ? "Government site" : "your site"}`, cell.overhead / h, "add", per);
    } else {
      add("Subcontractor's hourly rate", labor.company || ORIGIN[labor.payOrigin], labor.pay, "start", per);
      add("Rate growth", `${pct(bid.terms.escalation)} a year to reach this period`, labor.pay * (cell.growth - 1), "add", per);
      add("Handling", `${pct(r.handling)} of the subcontractor's rate`, cell.handling / h, "add", per);
    }
    add("G&A", `${pct(r.ga)} for running the company`, cell.ga / h, "add", per);
    add("Profit", `${pct(laborProfitRate(labor, clin, bid.terms))} of cost, rounded to a whole-cent rate`, cell.hours ? cell.profit / h : 0, "add", per);
    add("Billing rate", clin.type === "cost" || clin.type === "passthrough" ? "Estimated cost and fee per hour" : "Price for one hour", cell.rate ?? 0, "result", per);
    add("Hours", "Your estimate for this period", cell.hours, "add", "hours");
    add("Price", "Billing rate times hours", cell.price, "result");
    return { title: labor.title, period: bid.periods[index].name, steps, basis: labor.basis };
  }

  const cost = bid.costs.find((c) => c.id === lineId);
  if (!cost) return null;
  add("Cost to you", cost.fixedByGovernment ? "Amount the Government fixed for every offeror" : "Your estimate for this period", cost.amounts[periodId] ?? 0, "start");
  add("Price growth", `${pct(bid.terms.escalation)} a year to reach this period`, (cost.amounts[periodId] ?? 0) * (cell.growth - 1));
  if (isHandled(cost.kind)) add("Handling", `${pct(r.handling)} for buying and managing it`, cell.handling);
  add("G&A", `${pct(r.ga)} for running the company`, cell.ga);
  const fee = profitRateFor(cost, clin, bid.terms);
  add("Profit", clin.type === "tm" ? "None. The Government pays no profit on materials under time-and-materials" : clin.type === "passthrough" ? "None. This line item is paid at cost" : `${pct(fee)} of cost`, cell.profit);
  add("Price", cost.fixedByGovernment ? "Passed through with nothing added" : "What the Government pays", cell.price, "result");
  return { title: cost.title, period: bid.periods[index].name, steps, basis: cost.basis };
}
