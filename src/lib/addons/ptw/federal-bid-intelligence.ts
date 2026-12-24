import { z } from "zod";
import { TargetRange, type PriceToWinProvider, type QuestionFile, type TargetQuestion } from "./contract";

/** The part of Federal Bid Intelligence's deal record this adapter reads (backend/app/pass3_contracts.py, ForecastDeal). */
const Deal = z.object({
  id: z.string().min(1).max(200),
  confidence_summary: z.string().default(""),
  forecast_result: z.object({ low: z.number().nullable(), target: z.number().nullable(), high: z.number().nullable(), evidence_tier: z.string().nullish() }),
});

const SET_ASIDE: Record<TargetQuestion["setAside"], string | null> = { none: null, small: "Small Business", "8a": "8(a)", hubzone: "HUBZone", sdvosb: "SDVOSB", wosb: "WOSB" };

export class AddOnError extends Error {}

/** Talks to the Federal Bid Intelligence backend: POST /api/deals/ingest with the solicitation, then maps its range. */
export function federalBidIntelligence(o: { url: string; key?: string; webUrl?: string; fetch?: typeof fetch }): PriceToWinProvider {
  const base = o.url.replace(/\/+$/, "");
  const name = "Federal Bid Intelligence";
  return {
    name,
    async ask(q: TargetQuestion, files: QuestionFile[]): Promise<TargetRange> {
      const asOf = new Date().toISOString().slice(0, 10);
      const form = new FormData();
      for (const f of files) form.append("files", new Blob([f.bytes]), f.name);
      form.append("cutoff_date", asOf);
      if (q.hours) form.append("target_hours", String(Math.round(q.hours)));
      if (q.nonLabor !== null) form.append("odc_plug", String(Math.round(q.nonLabor)));
      // The backend rejects blank and unknown fields, so only known, filled ones are sent.
      const facts = { title: q.title, solicitation_number: q.solicitation, agency: q.agency, naics: q.naics, state: q.state, set_aside: SET_ASIDE[q.setAside] };
      form.append("metadata", JSON.stringify(Object.fromEntries(Object.entries(facts).filter(([, v]) => typeof v === "string" && v.trim()))));
      let r: Response;
      try {
        r = await (o.fetch ?? fetch)(`${base}/api/deals/ingest`, { method: "POST", body: form, headers: o.key ? { Authorization: `Bearer ${o.key}` } : {}, signal: AbortSignal.timeout(280_000) });
      } catch {
        throw new AddOnError("The Price to Win add-on did not answer. Your bid is not affected.");
      }
      if (r.status === 413) throw new AddOnError("These files are too large for the Price to Win add-on.");
      if (r.status === 422) throw new AddOnError("The Price to Win add-on could not read these files. Try the main solicitation as a PDF.");
      if (!r.ok) throw new AddOnError("The Price to Win add-on had a problem. Your bid is not affected.");
      const deal = Deal.safeParse(await r.json().catch(() => null));
      if (!deal.success) throw new AddOnError("The Price to Win add-on answered in a form FedPrice doesn't know. The two apps may be on different versions.");
      const { low, target, high, evidence_tier } = deal.data.forecast_result;
      const priced = [low, target, high].every((x) => x !== null && x > 0);
      return TargetRange.parse({
        version: 1,
        source: name,
        low: priced ? low : null,
        target: priced ? target : null,
        high: priced ? high : null,
        confidence: evidence_tier ? evidence_tier.replace(/_/g, " ").toLowerCase().slice(0, 60) : null,
        summary: (deal.data.confidence_summary || (priced ? "" : "It did not find enough comparable contracts for a number.")).slice(0, 1000),
        asOf,
        url: o.webUrl ? `${o.webUrl.replace(/\/+$/, "")}/deals/${encodeURIComponent(deal.data.id)}` : null,
      });
    },
  };
}
