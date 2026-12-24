import { describe, expect, it } from "vitest";
import { checkQuestionFiles, type TargetQuestion } from "@/lib/addons/ptw/contract";
import { federalBidIntelligence } from "@/lib/addons/ptw/federal-bid-intelligence";

const question: TargetQuestion = { title: "Service desk", solicitation: "", agency: "Example Agency", naics: "541513", state: null, setAside: "small", hours: 9400.4, nonLabor: 0 };
const files = [{ name: "rfp.pdf", bytes: new Uint8Array([1, 2, 3]) }];
const answer = (body: unknown, status = 200) => {
  const calls: Array<{ url: string; form: FormData; headers: Headers }> = [];
  const provider = federalBidIntelligence({ url: "https://addon.example/", key: "k", webUrl: "https://addon.example", fetch: (async (url: string, init: RequestInit) => {
    calls.push({ url, form: init.body as FormData, headers: new Headers(init.headers) });
    return Response.json(body, { status });
  }) as typeof fetch });
  return { provider, calls };
};

describe("Price to Win add-on", () => {
  it("sends the solicitation, hours and non-labor cost, and nothing private", async () => {
    const { provider, calls } = answer({ id: "d1", confidence_summary: "Two estimates agree.", forecast_result: { low: 90, target: 100, high: 110, evidence_tier: "TIER_1" } });
    const r = await provider.ask(question, files);
    expect(calls[0].url).toBe("https://addon.example/api/deals/ingest");
    expect(calls[0].headers.get("authorization")).toBe("Bearer k");
    const { form } = calls[0];
    expect([...new Set(form.keys())].sort()).toEqual(["cutoff_date", "files", "metadata", "odc_plug", "target_hours"]);
    expect(form.get("target_hours")).toBe("9400");
    // Blank and unknown fields are left out, because the backend refuses them.
    expect(JSON.parse(String(form.get("metadata")))).toEqual({ title: "Service desk", agency: "Example Agency", naics: "541513", set_aside: "Small Business" });
    expect(r).toMatchObject({ version: 1, low: 90, target: 100, high: 110, confidence: "tier 1", url: "https://addon.example/deals/d1" });
  });

  it("passes on 'not enough evidence' as an answer without a number", async () => {
    const { provider } = answer({ id: "d1", confidence_summary: "Labor coverage is incomplete.", forecast_result: { low: null, target: null, high: null, evidence_tier: "TIER_3" } });
    expect(await provider.ask(question, files)).toMatchObject({ target: null, low: null, high: null, summary: "Labor coverage is incomplete." });
  });

  it("explains failures in plain words", async () => {
    await expect(answer({ detail: "x" }, 422).provider.ask(question, files)).rejects.toThrow("could not read these files");
    await expect(answer({ hello: 1 }).provider.ask(question, files)).rejects.toThrow("different versions");
    expect(checkQuestionFiles([{ name: "a.txt", size: 1 }])).toContain("a.txt");
    expect(checkQuestionFiles([{ name: "a.pdf", size: 5_000_000 }])).toContain("4 MB");
    expect(checkQuestionFiles([{ name: "a.pdf", size: 5 }])).toBeNull();
  });
});
