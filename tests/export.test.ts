import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { calculate } from "@/lib/engine/calculate";
import { narrativeBuffer } from "@/lib/export/narrative";
import { createWorkbook } from "@/lib/export/workbook";
import { sampleBid } from "@/lib/sample";

const text = (bytes: Uint8Array) => Object.entries(unzipSync(bytes)).filter(([n]) => /\.xml$/.test(n)).map(([, b]) => strFromU8(b)).join("\n");

describe("exports", () => {
  it("never puts pay or indirect rates in the prices-only workbook", async () => {
    const bid = sampleBid();
    // Values no billing rate or price could equal by accident.
    bid.labor[0].pay = 61.2347;
    bid.rates = { ...bid.rates, fringe: 0.314159, ga: 0.127183, overheadGovernment: 0.111917, name: "SECRET RATE SET" };
    bid.terms = { ...bid.terms, profitLabor: 0.081329 };
    const xml = text(new Uint8Array(await createWorkbook(bid, "prices").xlsx.writeBuffer()));
    for (const secret of ["61.2347", "0.314159", "0.127183", "0.111917", "0.081329", "SECRET RATE SET", "Overhead", "Fringe", "Profit_labor", "Sample Cyber LLC"]) expect(xml).not.toContain(secret);
    expect(xml).toContain("Project manager");
    const all = text(new Uint8Array(await createWorkbook(bid, "full").xlsx.writeBuffer()));
    for (const shown of ["61.2347", "0.314159", "SECRET RATE SET"]) expect(all).toContain(shown);
  });

  it("keeps formulas out of names people type", async () => {
    const bid = sampleBid();
    bid.labor[0].title = '=HYPERLINK("http://example.com","x")';
    const wb = createWorkbook(bid, "full");
    expect(wb.getWorksheet("Labor")!.getCell("B5").type).toBe(3);
  });

  it("writes a narrative that states the total and leaves indirect rates out unless asked", async () => {
    const bid = sampleBid();
    const total = calculate(bid).total.price.toLocaleString("en-US", { minimumFractionDigits: 2 });
    const [prices, costs] = await Promise.all([narrativeBuffer(bid, false), narrativeBuffer(bid, true)]).then((x) => x.map((b) => text(new Uint8Array(b))));
    expect(prices).toContain(total);
    expect(prices).not.toContain("31.4%");
    expect(costs).toContain("31.4%");
    expect(prices).toContain("OPEN: finish or remove this row");
  });
});
