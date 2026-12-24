import { describe, expect, it } from "vitest";
import { calculate, growthByPeriod } from "@/lib/engine/calculate";
import { explainChange } from "@/lib/engine/diff";
import { receipt } from "@/lib/engine/explain";
import { cents, sum } from "@/lib/engine/money";
import { basePeriods, emptyBid, newCost, newLabor, setPeriods, spreadHours, tripCost } from "@/lib/engine/new-bid";
import { levers } from "@/lib/engine/solve";
import { Bid } from "@/lib/engine/types";
import { sampleBid } from "@/lib/sample";

const rates = { setId: null, name: "Test", origin: "estimate" as const, fringe: 0.3, overheadCompany: 0.2, overheadGovernment: 0.1, ga: 0.1, gaBase: "total_cost" as const, handling: 0.02, coveredPayroll: 0.2 };
function oneYear(): Bid {
  const b = emptyBid("Test", rates);
  return { ...b, periods: basePeriods(0), terms: { ...b.terms, escalation: 0.03, profitLabor: 0.08, profitSubs: 0.05, profitCosts: 0.05 } };
}
const person = (b: Bid, over = {}) => newLabor(b, "Engineer", { pay: 50, payOrigin: "yours", hours: Object.fromEntries(b.periods.map((p) => [p.id, 100])), ...over });

describe("price build-up", () => {
  it("matches the golden worked example", () => {
    // $50 x 100h, fringe 30%, overhead 20%, G&A 10%, profit 8%: cost $8,580.00, exact price $9,266.40, rate $92.664.
    const b = oneYear();
    b.clins = [{ ...b.clins[0], type: "cost" }];
    b.labor = [person(b)];
    const r = calculate(b);
    expect(r.total.pay).toBe(5000);
    expect(r.total.fringe).toBeCloseTo(1500, 8);
    expect(r.total.overhead).toBeCloseTo(1300, 8);
    expect(r.total.ga).toBeCloseTo(780, 8);
    expect(r.total.cost).toBeCloseTo(8580, 8);
    expect(r.total.price).toBe(9266.4);
    expect(r.wrap).toBeCloseTo(1.85328, 8);
  });

  it("ties fixed-price labor to a whole-cent rate times hours", () => {
    const b = oneYear();
    b.labor = [person(b)];
    const cell = calculate(b).lines[0].periods.p0;
    expect(cell.rate).toBe(92.66);
    expect(cell.price).toBe(9266);
    expect(cell.cost + cell.profit).toBeCloseTo(cell.price, 10);
  });

  it("uses the Government-site overhead rate for on-site people", () => {
    const b = oneYear();
    b.labor = [person(b, { site: "government" })];
    expect(calculate(b).total.overhead).toBeCloseTo(650, 8);
  });

  it("handles subcontractors under both G&A bases", () => {
    const b = oneYear();
    b.labor = [person(b, { who: "subcontractor", pay: 100 })];
    let t = calculate(b).total;
    expect([t.subs, t.handling, t.ga]).toEqual([10000, 200, expect.closeTo(1020, 8)]);
    expect(t.pay).toBe(0);
    t = calculate({ ...b, rates: { ...rates, gaBase: "value_added" } }).total;
    expect(t.ga).toBe(0);
    const travel = { ...b, labor: [], costs: [newCost(b, "travel", "Trip", { amounts: { p0: 1000 } })], rates: { ...rates, gaBase: "value_added" as const } };
    expect(calculate(travel).total.ga).toBeCloseTo(100, 8);
  });

  it("pays no profit on time-and-materials travel, and passes Government-fixed amounts through untouched", () => {
    const b = oneYear();
    b.clins = [{ ...b.clins[0], type: "tm" }];
    b.costs = [newCost(b, "travel", "Trip", { amounts: { p0: 1000 } })];
    expect(calculate(b).total).toMatchObject({ profit: 0, price: 1100 });
    b.costs = [newCost(b, "travel", "Plug", { amounts: { p0: 25000 }, fixedByGovernment: true })];
    expect(calculate(b).total).toMatchObject({ price: 25000, ga: 0, profit: 0 });
  });

  it("prices covered workers with health and welfare dollars and no pay growth", () => {
    const b = { ...oneYear(), periods: basePeriods(1) };
    b.labor = [person(b, { pay: 20, covered: { occupation: "Janitor", wage: 18, healthWelfare: 5.92 } })];
    const { p0, p1 } = calculate(b).lines[0].periods;
    expect(p0.fringe).toBeCloseTo(592 + 400, 8);
    expect(p1.rate).toBe(p0.rate);
  });
});

describe("pay growth", () => {
  it("steps once a year and averages a period that crosses an anniversary", () => {
    const g = growthByPeriod([{ id: "a", name: "", kind: "base", months: 6 }, { id: "b", name: "", kind: "option", months: 12 }, { id: "c", name: "", kind: "extension", months: 6 }], 0.04);
    expect(g[0]).toBe(1);
    expect(g[1]).toBeCloseTo(1.02, 10);
    expect(g[2]).toBe(g[1]);
    expect(growthByPeriod([{ id: "a", name: "", kind: "base", months: 24 }], 0.04)[0]).toBeCloseTo(1.02, 10);
  });
  it("keeps the yearly level when periods are added or resized", () => {
    const b = { ...oneYear(), periods: basePeriods(1) };
    b.labor = [person(b, { hours: spreadHours(b, 1880) })];
    const next = setPeriods(b, [...b.periods, { id: "x", name: "Extension", kind: "extension", months: 6 }]);
    expect(next.labor[0].hours).toEqual({ p0: 1880, p1: 1880, x: 940 });
  });
});

describe("the sample bid", () => {
  const bid = sampleBid();
  const r = calculate(bid);
  it("is valid and every total adds up to the cent", () => {
    expect(Bid.safeParse(bid).success).toBe(true);
    expect(cents(sum(Object.values(r.periods).map((p) => p.price)))).toBe(cents(r.total.price));
    expect(cents(sum(Object.values(r.clins).map((c) => c.total.price)))).toBe(cents(r.total.price));
    expect(cents(sum(r.lines.map((l) => l.total.price)))).toBe(cents(r.total.price));
    const t = r.total;
    expect(t.pay + t.fringe + t.overhead + t.subs + t.travel + t.materials + t.other + t.handling + t.ga + t.profit).toBeCloseTo(t.price, 4);
  });

  it("explains every cell with steps that lead to its price", () => {
    for (const l of r.lines) for (const p of bid.periods) {
      const cell = l.periods[p.id];
      const { steps } = receipt(bid, r, l.id, p.id)!;
      expect(steps.at(-1)!.value).toBe(cell.price);
      if (l.kind === "labor" && cell.hours) {
        const i = steps.findIndex((s) => s.label === "Billing rate");
        expect(sum(steps.slice(0, i).map((s) => s.value))).toBeCloseTo(steps[i].value, 2);
      } else if (l.kind === "cost") expect(sum(steps.slice(0, -1).map((s) => s.value))).toBeCloseTo(cell.price, 2);
    }
  });

  it("finds changes that really land on the target", () => {
    for (const target of [r.total.price * 0.96, r.total.price * 1.04]) {
      const found = levers(bid, target);
      expect(found.length).toBeGreaterThan(3);
      const good = found.filter((l) => l.reaches);
      expect(good.length).toBeGreaterThan(0);
      for (const l of good) {
        expect(calculate(l.bid).total.price).toBe(l.price);
        expect(Math.abs(l.price - target) / target).toBeLessThan(0.002);
      }
    }
  });

  it("accounts for every dollar between two versions", () => {
    const next: Bid = structuredClone(bid);
    next.rates.fringe += 0.02;
    next.terms.escalation = 0.025;
    next.labor[0].pay += 4;
    next.labor[1].hours[next.periods[0].id] -= 300;
    next.labor.splice(2, 1);
    next.labor.push(newLabor(next, "Data analyst"));
    next.costs[0].amounts[next.periods[1].id] += 5000;
    const changes = explainChange(bid, next);
    expect(changes.length).toBeGreaterThanOrEqual(7);
    expect(cents(sum(changes.map((c) => c.effect)))).toBe(cents(calculate(next).total.price - r.total.price));
  });
});

it("costs a trip with 75% meals on travel days", () => {
  expect(tripCost({ trips: 2, people: 3, nights: 2, airfare: 400, ground: 100, lodging: 150, meals: 80 })).toBe(6 * (500 + 300 + 80 * 2.5));
});
