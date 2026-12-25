import { PLACEHOLDER_RATES } from "../rates/books";
import { guessLevel, matchOccupation, RECENT_PAY_GROWTH, rangeFor, suggestedPay } from "../reference/wages";
import type { Bid, CostKind, CostLine, IndirectRates, LaborLine, Period } from "./types";

let counter = 0;
export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const basePeriods = (options: number): Period[] => [
  { id: "p0", name: "Base year", kind: "base", months: 12 },
  ...Array.from({ length: options }, (_, i): Period => ({ id: `p${i + 1}`, name: `Option year ${i + 1}`, kind: "option", months: 12 })),
];

export function emptyBid(title: string, rates: IndirectRates = PLACEHOLDER_RATES): Bid {
  return {
    schema: 1,
    basics: { title, solicitation: "", agency: "", dueDate: null, startDate: null, kind: "firm", roughSpread: 0.25, role: "prime", competed: true, department: "civilian", evaluation: "unknown", setAside: "none", work: "services", state: null, naics: "", statedBudget: null },
    periods: basePeriods(4),
    clins: [{ id: "c1", number: "0001", title: "Services", type: "ffp" }],
    labor: [],
    costs: [],
    rates,
    terms: { escalation: RECENT_PAY_GROWTH, hoursPerYear: 1880, profitLabor: 0.08, profitSubs: 0.05, profitCosts: 0.05 },
    target: null,
    requirements: [],
    clauses: [],
    assumptions: ["Work starts on the date in the solicitation, or later if award is later.", "The Government gives access, badges and equipment it has promised on time."],
  };
}

export const spreadHours = (bid: Pick<Bid, "periods">, hoursPerYear: number) => Object.fromEntries(bid.periods.map((p) => [p.id, Math.round((hoursPerYear * p.months) / 12)]));
export const spreadAmount = (bid: Pick<Bid, "periods">, perYear: number) => Object.fromEntries(bid.periods.map((p) => [p.id, Math.round(((perYear * p.months) / 12) * 100) / 100]));

/** A role with its job match, level and a market pay estimate already filled in. */
export function newLabor(bid: Bid, title: string, over: Partial<LaborLine> = {}): LaborLine {
  const soc = over.soc !== undefined ? over.soc : matchOccupation(title);
  const level = over.level ?? guessLevel(title);
  const site = over.site ?? "company";
  const range = rangeFor({ soc, site }, bid.basics.state);
  return {
    id: newId("l"), clinId: bid.clins[0].id, title, soc, level, who: "employee", company: "", similarlySituated: false, site,
    pay: range ? suggestedPay(range, level) : 0, payOrigin: range ? "bls" : "placeholder", hours: spreadHours(bid, bid.terms.hoursPerYear), covered: null, basis: "", ...over,
  };
}

export const newCost = (bid: Bid, kind: CostKind, title: string, over: Partial<CostLine> = {}): CostLine => ({
  id: newId("x"), clinId: bid.clins[0].id, kind, title, company: "", similarlySituated: false, amounts: spreadAmount(bid, 0), escalate: kind === "travel", fixedByGovernment: false, trip: null, quoteId: null, basis: "", ...over,
});

/** Adding or resizing a period keeps every line's yearly level, so a new option year never starts at zero. */
export function setPeriods(bid: Bid, periods: Period[]): Bid {
  const last = bid.periods.filter((p) => p.kind !== "extension").at(-1) ?? bid.periods[0];
  const fill = (values: Record<string, number>, digits: number) =>
    Object.fromEntries(
      periods.map((p) => {
        const old = bid.periods.find((x) => x.id === p.id);
        const from = old ?? last;
        const v = values[from.id] ?? 0;
        const k = 10 ** digits;
        return [p.id, old && old.months === p.months ? v : Math.round(((v * p.months) / from.months) * k) / k];
      }),
    );
  return { ...bid, periods, labor: bid.labor.map((l) => ({ ...l, hours: fill(l.hours, 0) })), costs: bid.costs.map((c) => ({ ...c, amounts: fill(c.amounts, 2) })) };
}

/** Cost of one year of a repeating trip: airfare, ground, lodging, and meals at 75% on the first and last day. */
export function tripCost(t: { trips: number; people: number; nights: number; airfare: number; ground: number; lodging: number; meals: number }): number {
  const mealDays = t.nights > 0 ? t.nights - 1 + 2 * 0.75 : 0.75;
  return Math.round(t.trips * t.people * (t.airfare + t.ground + t.lodging * t.nights + t.meals * mealDays) * 100) / 100;
}

/** Hours in a line's first period with any, as a yearly figure, and whether every period runs at that same level. */
export function yearlyHours(bid: Pick<Bid, "periods">, line: Pick<LaborLine, "hours">): { perYear: number; steady: boolean } {
  const rates = bid.periods.map((p) => ((line.hours[p.id] ?? 0) * 12) / p.months);
  const perYear = rates.find((r) => r > 0) ?? 0;
  return { perYear, steady: rates.every((r) => Math.abs(r - perYear) < 1) };
}

/** Renames a role. A pay estimate that was only ever a guess follows the new title. */
export function renameLabor(bid: Bid, line: LaborLine, title: string): LaborLine {
  const soc = line.soc === matchOccupation(line.title) || !line.soc ? matchOccupation(title) : line.soc;
  const level = line.level === guessLevel(line.title) ? guessLevel(title) : line.level;
  return estimatePay(bid, { ...line, title, soc, level });
}

/** Refreshes the market estimate unless the person has typed their own pay. */
export function estimatePay(bid: Bid, line: LaborLine): LaborLine {
  if (line.payOrigin === "yours" || line.payOrigin === "solicitation") return line;
  const range = rangeFor(line, bid.basics.state);
  return range ? { ...line, pay: suggestedPay(range, line.level), payOrigin: "bls" } : { ...line, payOrigin: "placeholder" };
}
