import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { askJson } from "@/lib/ai/ask";
import { AiReading, checkReading, READER_INSTRUCTIONS } from "@/lib/reader/ai";
import { SAMPLE_PAGES } from "@/lib/sample-solicitation";

/** A stand-in for the AI service that gives prepared replies. */
const model = (...replies: string[]) => {
  let n = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => ({ content: [{ type: "text", text: replies[n++] }], finishReason: { unified: "stop", raw: undefined }, usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } }, warnings: [] }),
  });
};
const reading = {
  summary: "Runs an IT service desk.", trips: [], purchases: [], instructions: [], questions: [],
  roles: [
    { title: "Service desk technician", people: 4, hoursPerYear: null, site: "government", covered: false, stated: false, reason: "1,900 tickets a month.", source: { doc: "Sample solicitation.pdf", page: "3", quote: "The current service desk handles about 1,900 tickets a month" } },
    { title: "Astronaut", people: 1, hoursPerYear: null, site: "government", covered: false, stated: true, reason: "Invented.", source: { doc: "Sample solicitation.pdf", page: "3", quote: "The contractor shall fly to the moon" } },
  ],
};
const ask = (m: MockLanguageModelV4) => askJson({ schema: AiReading, system: READER_INSTRUCTIONS, prompt: "text", model: m });

describe("asking the AI reader", () => {
  it("reads a good reply and marks a quote that isn't in the files", async () => {
    const checked = checkReading(await ask(model(`Here you go:\n${JSON.stringify(reading)}`)), SAMPLE_PAGES);
    expect(checked.roles.map((r) => [r.title, r.source.verified])).toEqual([["Service desk technician", true], ["Astronaut", false]]);
  });
  it("asks once more after a broken reply", async () => {
    const m = model('{"summary": 5}', JSON.stringify(reading));
    expect((await ask(m)).summary).toBe(reading.summary);
    expect(m.doGenerateCalls).toHaveLength(2);
  });
  it("gives up politely after two broken replies, and explains a rejected key", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(ask(model("no", "still no"))).rejects.toThrow(/could not be used/);
    const refused = new MockLanguageModelV4({ doGenerate: async () => Promise.reject(Object.assign(new Error("Invalid API key"), { statusCode: 401 })) });
    await expect(ask(refused)).rejects.toThrow(/did not accept this site's key/);
  });
});
