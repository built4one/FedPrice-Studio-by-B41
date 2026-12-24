import { describe, expect, it } from "vitest";
import { runChecks } from "@/lib/checks/run";
import { calculate } from "@/lib/engine/calculate";
import { emptyBid } from "@/lib/engine/new-bid";
import { readLaborTable, toLabor } from "@/lib/import-labor";
import { sampleBid } from "@/lib/sample";

describe("pasting a labor table from Excel", () => {
  it("reads a table with headings and turns salaries into hourly pay", () => {
    const rows = readLaborTable("Labor Category\tSalary\tFTE\nProject Manager\t$130,000\t1\nHelp Desk Technician\t$62,400\t3\nTotal\t$317,200\t4");
    expect(rows).toEqual([
      { title: "Project Manager", pay: 62.5, people: 1, hours: [] },
      { title: "Help Desk Technician", pay: 30, people: 3, hours: [] },
    ]);
  });
  it("keeps hours by year and leaves out a total column", () => {
    const [r] = readLaborTable("Role\tHourly pay\tBase hours\tOption 1 hours\tTotal hours\nAnalyst\t48.25\t1880\t940\t2820");
    expect(r).toEqual({ title: "Analyst", pay: 48.25, people: null, hours: [1880, 940] });
    const bid = { ...emptyBid("Test"), periods: emptyBid("Test").periods.slice(0, 2) };
    const line = toLabor(bid, r);
    expect(Object.values(line.hours)).toEqual([1880, 940]);
    expect(line).toMatchObject({ pay: 48.25, payOrigin: "yours" });
  });
  it("reads a bare list, and estimates pay when none is given", () => {
    const rows = readLaborTable("Systems Administrator, 2\nNetwork Engineer, $71.00, 1");
    expect(rows).toMatchObject([{ title: "Systems Administrator", pay: null, people: 2 }, { title: "Network Engineer", pay: 71, people: 1 }]);
    const line = toLabor(emptyBid("Test"), rows[0]);
    expect(line.payOrigin).toBe("bls");
    expect(line.pay).toBeGreaterThan(20);
    expect(line.hours.p0).toBe(3760);
  });
});

describe("checks for typing slips", () => {
  const run = (change: (b: ReturnType<typeof sampleBid>) => void) => {
    const b = sampleBid();
    change(b);
    return runChecks(b, calculate(b)).filter((c) => c.level !== "pass");
  };
  it("says nothing about normal numbers", () => expect(run(() => {}).map((c) => c.id)).not.toContain("odd-rates"));
  it("catches a yearly salary typed as hourly pay", () => expect(run((b) => (b.labor[0].pay = 134_000)).find((c) => c.id === "salary-as-hourly")).toMatchObject({ level: "fix", lines: ["l1"] }));
  it("catches a profit rate with extra digits", () => expect(run((b) => (b.terms.profitLabor = 0.812)).find((c) => c.id === "odd-rates")).toMatchObject({ level: "fix", step: "rates" }));
  it("asks about a high but possible rate", () => expect(run((b) => (b.rates.ga = 0.7)).find((c) => c.id === "odd-rates")).toMatchObject({ level: "review" }));
});
