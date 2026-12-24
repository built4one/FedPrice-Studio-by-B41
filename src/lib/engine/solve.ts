import { calculate } from "./calculate";
import { round } from "./money";
import type { Bid } from "./types";

export type LeverId = "profit" | "pay" | "hours" | "subs" | "escalation";

export interface Lever {
  id: LeverId;
  name: string;
  /** What this one change would have to be, in words. */
  change: string;
  /** False when the target is out of reach with this lever alone. */
  reaches: boolean;
  /** Total price after the change (or at the lever's limit). */
  price: number;
  profit: number;
  profitRate: number;
  consequence: string;
  bid: Bid;
}

const pct = (x: number, digits = 1) => `${round(x * 100, digits).toLocaleString("en-US", { maximumFractionDigits: digits })}%`;
const signed = (x: number) => `${x >= 0 ? "+" : "−"}${pct(Math.abs(x))}`;
const scale = (o: Record<string, number>, k: number, digits: number) => Object.fromEntries(Object.entries(o).map(([p, v]) => [p, round(v * k, digits)]));

interface Definition {
  id: LeverId;
  name: string;
  min: number;
  max: number;
  applies: (b: Bid) => boolean;
  apply: (b: Bid, x: number) => Bid;
  describe: (b: Bid, x: number, after: { profitRate: number }) => string;
  consequence: (up: boolean) => string;
}

const LEVERS: Definition[] = [
  {
    id: "profit",
    name: "Profit",
    min: 0,
    max: 4,
    applies: (b) => b.terms.profitLabor + b.terms.profitSubs + b.terms.profitCosts > 0,
    apply: (b, x) => ({ ...b, terms: { ...b.terms, profitLabor: round(b.terms.profitLabor * x, 5), profitSubs: round(b.terms.profitSubs * x, 5), profitCosts: round(b.terms.profitCosts * x, 5) } }),
    describe: (b, x, after) => `Profit goes to ${pct(after.profitRate)} of cost`,
    consequence: (up) => (up ? "You keep the difference. Check it still looks reasonable to the buyer." : "Nothing about the work changes. You earn less on every hour."),
  },
  {
    id: "pay",
    name: "Your people's pay",
    min: 0.75,
    max: 1.35,
    applies: (b) => b.labor.some((l) => l.who === "employee" && !l.covered),
    apply: (b, x) => ({ ...b, labor: b.labor.map((l) => (l.who === "employee" && !l.covered ? { ...l, pay: round(l.pay * x, 2) } : l)) }),
    describe: (_b, x) => `Pay changes by ${signed(x - 1)} across the team`,
    consequence: (up) => (up ? "Easier hiring and a stronger staffing story." : "Only works if you can really hire at the lower pay. Positions under a wage determination are left alone."),
  },
  {
    id: "hours",
    name: "Hours",
    min: 0.6,
    max: 1.5,
    applies: (b) => b.labor.length > 0,
    apply: (b, x) => ({ ...b, labor: b.labor.map((l) => ({ ...l, hours: scale(l.hours, x, 0) })) }),
    describe: (_b, x) => `Hours change by ${signed(x - 1)} across the team`,
    consequence: (up) => (up ? "More coverage. Say in the basis of estimate what the extra hours buy." : "Your technical volume has to show the work still gets done. Leave stated staffing levels alone."),
  },
  {
    id: "subs",
    name: "Subcontractor prices",
    min: 0.75,
    max: 1.35,
    applies: (b) => b.labor.some((l) => l.who === "subcontractor") || b.costs.some((c) => c.kind === "subcontract" && !c.fixedByGovernment),
    apply: (b, x) => ({
      ...b,
      labor: b.labor.map((l) => (l.who === "subcontractor" ? { ...l, pay: round(l.pay * x, 2) } : l)),
      costs: b.costs.map((c) => (c.kind === "subcontract" && !c.fixedByGovernment ? { ...c, amounts: scale(c.amounts, x, 2) } : c)),
    }),
    describe: (_b, x) => `Subcontractor quotes change by ${signed(x - 1)}`,
    consequence: () => "Needs a new written quote from each subcontractor before you submit.",
  },
  {
    id: "escalation",
    name: "Yearly pay growth",
    min: 0,
    max: 0.08,
    applies: (b) => b.periods.length > 1 && b.labor.some((l) => !l.covered),
    apply: (b, x) => ({ ...b, terms: { ...b.terms, escalation: round(x, 5) } }),
    describe: (_b, x) => `Yearly growth goes to ${pct(x, 2)}`,
    consequence: (up) => (up ? "More cushion in the option years." : "If raises run higher than this, the option years come out of your profit."),
  },
];

/** For each lever, finds the single change that brings the total to the target. */
export function levers(bid: Bid, target: number): Lever[] {
  const start = calculate(bid).total.price;
  const up = target > start;
  return LEVERS.filter((l) => l.applies(bid)).map((l) => {
    const priceAt = (x: number) => calculate(l.apply(bid, x)).total.price;
    const limit = up ? l.max : l.min;
    const best = priceAt(limit);
    const reaches = up ? best >= target : best <= target;
    let x = limit;
    if (reaches) {
      let [lo, hi] = [l.min, l.max];
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (priceAt(mid) < target) lo = mid;
        else hi = mid;
      }
      x = (lo + hi) / 2;
    }
    const next = l.apply(bid, x);
    const { total, profitRate } = calculate(next);
    return { id: l.id, name: l.name, change: l.describe(bid, x, { profitRate }), reaches, price: total.price, profit: total.profit, profitRate, consequence: l.consequence(up), bid: next };
  });
}
