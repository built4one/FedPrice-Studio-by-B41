import { describe, expect, it } from "vitest";
import wages from "@/data/wages.json";
import { runChecks } from "@/lib/checks/run";
import { calculate } from "@/lib/engine/calculate";
import { emptyBid, newLabor } from "@/lib/engine/new-bid";
import { buildRates, parseMoney, readBooks, sortAccount, splitRow } from "@/lib/rates/books";
import { CLAUSES } from "@/lib/reference/clauses";
import { guessLevel, matchOccupation, payRange } from "@/lib/reference/wages";
import { sampleBid } from "@/lib/sample";

const CSV = `Example Services LLC
Profit and Loss
January - December 2026

,Total
Income
Services Revenue,"1,850,000.00"
Total Income,"$1,850,000.00"
Cost of Goods Sold
Direct Labor,"800,000.00"
Subcontractors,"120,000.00"
Total Cost of Goods Sold,"$920,000.00"
Gross Profit,"$930,000.00"
Expenses
Officer Compensation,"110,000.00"
Bench Time Wages,"40,000.00"
Payroll Taxes,"80,750.00"
Health Insurance,"96,000.00"
401(k) Match,"28,500.00"
Paid Time Off,"84,750.00"
Office Rent,"36,000.00"
Accounting and Legal,"24,000.00"
Software Subscriptions,"18,000.00"
Alcohol and Entertainment,"2,400.00"
Interest Expense,"6,100.00"
Penalties and Fines,500.00
Total Expenses,"$527,000.00"
Net Income,"$403,000.00"`;

describe("rates from a company's books", () => {
  const accounts = readBooks(CSV.split("\n").map((l) => splitRow(l, ",")));
  const by = (name: string) => accounts.find((a) => a.name === name);

  it("sorts accounts and leaves totals out", () => {
    expect(accounts.some((a) => /total|gross profit|net income/i.test(a.name))).toBe(false);
    expect(by("Services Revenue")?.bucket).toBe("ignore");
    expect(by("Direct Labor")?.bucket).toBe("direct_labor");
    expect(by("Officer Compensation")?.bucket).toBe("ga_labor");
    expect(by("Bench Time Wages")?.bucket).toBe("overhead_labor");
    for (const f of ["Payroll Taxes", "Health Insurance", "401(k) Match", "Paid Time Off"]) expect(by(f)?.bucket).toBe("fringe");
    expect(by("Subcontractors")?.bucket).toBe("direct_cost");
  });

  it("keeps costs the Government won't pay out of the rates, with the rule", () => {
    expect(by("Alcohol and Entertainment")).toMatchObject({ bucket: "unallowable", rule: "FAR 31.205-51" });
    expect(by("Interest Expense")).toMatchObject({ bucket: "unallowable", rule: "FAR 31.205-20" });
    expect(by("Penalties and Fines")).toMatchObject({ bucket: "unallowable", rule: "FAR 31.205-15" });
    expect(buildRates(accounts).unallowable).toBe(9000);
  });

  it("works out the three rates by hand-checkable arithmetic", () => {
    const { rates } = buildRates(accounts);
    // Fringe 290,000 over all pay of 950,000.
    expect(rates.fringe).toBeCloseTo(290_000 / 950_000, 4);
    const f = 1 + 290_000 / 950_000;
    // Software plus bench time with fringe, over billable pay with fringe.
    const overheadPool = 18_000 + 40_000 * f;
    expect(rates.overheadCompany).toBeCloseTo(overheadPool / (800_000 * f), 4);
    const gaPool = 36_000 + 24_000 + 110_000 * f;
    expect(rates.ga).toBeCloseTo(gaPool / (800_000 * f + overheadPool + 120_000), 4);
  });

  it("recovers every allowable dollar when the rates are applied back to the books", () => {
    const { rates, steps } = buildRates(accounts);
    const allowable = accounts.filter((a) => !["unallowable", "ignore", "unsorted"].includes(a.bucket)).reduce((t, a) => t + a.amount, 0);
    const loaded = 800_000 * (1 + steps[0].rate) * (1 + steps[1].rate) + 120_000;
    expect(loaded * (1 + steps[2].rate)).toBeCloseTo(allowable, 4);
    expect(rates.gaBase).toBe("total_cost");
  });

  it("handles the amounts and names people really have", () => {
    expect(["$1,200.50", "(300)", "-45", "", "n/a", "12%"].map(parseMoney)).toEqual([1200.5, -300, -45, null, null, null]);
    expect(sortAccount("Employer 401k contribution").bucket).toBe("fringe");
    expect(sortAccount("Charitable contributions").bucket).toBe("unallowable");
    expect(sortAccount("Wages").bucket).toBe("unsorted");
    expect(sortAccount("Sales commissions").bucket).not.toBe("ignore");
    expect(sortAccount("Fuel").bucket).toBe("ga");
    expect(sortAccount("Zorblax").bucket).toBe("unsorted");
  });
});

describe("market pay", () => {
  it("only points at occupations that are in the data", () => {
    const titles = ["Program Manager", "Project Manager", "Software Engineer", "Senior Systems Engineer", "Cybersecurity Analyst", "Help Desk Technician", "Data Scientist", "Janitor", "Security Guard", "Registered Nurse", "Electrician", "Administrative Assistant", "Network Engineer", "Database Administrator", "Technical Writer", "Accountant", "Logistics Analyst", "Budget Analyst"];
    const codes = titles.map(matchOccupation);
    codes.forEach((c, i) => expect(c, titles[i]).toBeTruthy());
    for (const c of codes) expect((wages.occupations as Record<string, unknown>)[c!]).toBeTruthy();
    expect(matchOccupation("Zorblax Wrangler")).toBeNull();
  });
  it("adjusts for the state and reads seniority from the title", () => {
    const [ca, ms] = ["CA", "MS"].map((s) => payRange("15-1252", s)!);
    expect(ca.middle).toBeGreaterThan(ms.middle);
    expect(["Junior Analyst", "Analyst", "Senior Analyst"].map(guessLevel)).toEqual(["entry", "typical", "senior"]);
    expect(["Service Desk Manager", "Project Manager", "Program Manager"].map(guessLevel)).toEqual(["senior", "typical", "typical"]);
  });
});

describe("the expert review", () => {
  const check = (bid: ReturnType<typeof sampleBid>, id: string) => runChecks(bid, calculate(bid), Date.parse("2027-02-01")).find((c) => c.id === id);
  it("finds what was left unfinished in the sample", () => {
    const b = sampleBid();
    expect(check(b, "basis")).toMatchObject({ level: "review", lines: ["l5"] });
    expect(check(b, "extension")?.level).toBe("review");
    expect(check(b, "requirements")?.level).toBe("review");
    expect(runChecks(b, calculate(b), Date.parse("2027-02-01")).filter((c) => c.level === "fix")).toEqual([]);
  });
  it("stops placeholder rates, pay under the wage floor and a fee over the limit", () => {
    const b = emptyBid("x");
    b.labor = [newLabor(b, "Janitor", { covered: { occupation: "Janitor", wage: 18, healthWelfare: 5.92 }, pay: 17.5 })];
    expect(check(b, "placeholder-rates")?.level).toBe("fix");
    expect(check(b, "wage-floor")?.level).toBe("fix");
    b.clins[0].type = "cost";
    b.terms.profitLabor = 0.1;
    expect(check(b, "fee-limit")?.level).toBe("pass");
    b.terms.profitLabor = 0.11;
    expect(check(b, "fee-limit")?.level).toBe("fix");
  });
  it("applies the subcontracting limit only to a set-aside prime", () => {
    const b = sampleBid();
    b.labor = b.labor.map((l) => (["l1", "l2", "l3", "l4"].includes(l.id) ? { ...l, who: "subcontractor" as const } : l));
    expect(check(b, "sub-limit")?.level).toBe("fix");
    b.labor = b.labor.map((l) => ({ ...l, similarlySituated: true }));
    expect(check(b, "sub-limit")?.level).toBe("pass");
    b.basics.setAside = "none";
    expect(check(b, "sub-limit")).toBeUndefined();
  });
  it("gives every clause a distinct key and a plain meaning", () => {
    expect(new Set(CLAUSES.map((c) => c.key)).size).toBe(CLAUSES.length);
    for (const c of CLAUSES) expect(c.meaning.length).toBeGreaterThan(30);
  });
});
