import { afterEach, describe, expect, it, vi } from "vitest";
import { endingSoon, similarAwards } from "@/lib/server/awards";

const NOW = Date.UTC(2026, 11, 24);
const DAY = 86_400_000;
const day = (n: number) => new Date(NOW + n * DAY).toISOString().slice(0, 10);
const row = (id: string, end: string, over: Record<string, unknown> = {}) => ({ generated_internal_id: `CONT_AWD_${id}`, "Award ID": id, "Recipient Name": "ACME LLC", "Start Date": "2024-01-01", "End Date": end, "Award Amount": 500_000, "Awarding Agency": "Department of the Interior", "Awarding Sub Agency": "National Park Service", Description: "JANITORIAL SERVICES", NAICS: { code: "561720", description: "JANITORIAL SERVICES" }, "Place of Performance State Code": "VA", ...over });

/** Stands in for USAspending, which sorts by end date, latest first, 100 to a page. */
function usaspending(all: Array<ReturnType<typeof row>>) {
  const asked: Array<{ page: number; filters: Record<string, unknown> }> = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
    const { page, limit, filters } = JSON.parse(init.body) as { page: number; limit: number; filters: Record<string, unknown> };
    asked.push({ page, filters });
    const results = all.slice((page - 1) * limit, page * limit);
    return !results.length && page > 1 ? new Response("{}", { status: 422 }) : Response.json({ results });
  }));
  return asked;
}
afterEach(() => vi.unstubAllGlobals());
const ask = { naics: ["561720"], words: "", agency: "", state: "", min: 0, max: null, page: null };

describe("contracts ending soon", () => {
  it("finds the right stretch of a long list in a few questions, soonest first, and leaves out what has ended", async () => {
    // 3,000 contracts, from five years out down to a year ago.
    const asked = usaspending(Array.from({ length: 3_000 }, (_, i) => row(`C${i}`, day(1_825 - Math.round((i * 2_190) / 3_000)))));
    const r = await endingSoon({ ...ask, around: 9 }, NOW);
    const ends = r.awards.map((a) => (Date.parse(a.end) - NOW) / DAY);
    expect(Math.min(...ends.map((d) => Math.abs(d - 274)))).toBeLessThan(46);
    expect(ends).toEqual([...ends].sort((a, b) => a - b));
    expect([r.earlier, r.later, asked.length <= 7]).toEqual([true, true, true]);
    const soon = await endingSoon({ ...ask, around: 0 }, NOW);
    expect(soon.awards.length).toBeGreaterThan(0);
    expect(soon.awards.every((a) => a.end >= day(0))).toBe(true);
  });

  it("handles one short page and no matches", async () => {
    usaspending([row("A", day(400)), row("B", day(30), { "Awarding Sub Agency": "Departmental Offices" }), row("OLD", day(-30))]);
    expect(await endingSoon({ ...ask, around: 9 }, NOW)).toMatchObject({ awards: [{ number: "B", office: "Department of the Interior" }, { number: "A", office: "National Park Service" }], page: 1, earlier: false, later: false });
    usaspending([]);
    expect(await endingSoon({ ...ask, around: 9 }, NOW)).toMatchObject({ awards: [], earlier: false, later: false });
  });

  it("asks for a word or a code, and explains an outage in plain words", async () => {
    await expect(endingSoon({ ...ask, naics: [], words: "ab", around: 9 }, NOW)).rejects.toThrow("Enter an industry code");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    await expect(endingSoon({ ...ask, around: 9 }, NOW)).rejects.toThrow("USAspending.gov could not answer");
  });
});

describe("who did this before", () => {
  it("ranks by shared words and place, and leaves out other work", async () => {
    usaspending([
      row("FAR", day(100), { Description: "JANITORIAL SERVICES VISITOR CENTER", "Place of Performance State Code": "OR" }),
      row("NEAR", day(100), { Description: "JANITORIAL SERVICES VISITOR CENTER" }),
      row("NEAR", day(100), { Description: "JANITORIAL SERVICES VISITOR CENTER" }),
      row("NO", day(100), { Description: "ELEVATOR PARTS" }),
    ]);
    const r = await similarAwards({ title: "Janitorial Services for the Visitor Center", naics: "561720", agency: "Department of the Interior", office: "National Park Service", state: "VA" }, NOW);
    expect(r.map((a) => a.number)).toEqual(["NEAR", "FAR"]);
  });
});
