"use client";
import { useState } from "react";
import { receipt, type Step } from "@/lib/engine/explain";
import type { Bid, Result } from "@/lib/engine/types";
import { num, usd } from "@/lib/format";

const show = (s: Step) => {
  const plus = s.role === "add" && s.format !== "hours" && s.value > 0 ? "+" : "";
  return s.format === "hours" ? `× ${num(s.value)}` : `${plus}${usd(s.value, 2)}`;
};

/** How one number was made, step by step. */
export function Receipt({ bid, result, lineId }: { bid: Bid; result: Result; lineId: string }) {
  const [periodId, setPeriod] = useState(bid.periods[0].id);
  const period = bid.periods.some((p) => p.id === periodId) ? periodId : bid.periods[0].id;
  const r = receipt(bid, result, lineId, period);
  if (!r) return null;
  return (
    <section aria-label={`How the price for ${r.title} is built`} className="self-start rounded-lg border border-line bg-paper p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[15px] font-semibold">How this price is built</h4>
        {bid.periods.length > 1 && (
          <select className="field field-small !w-auto" aria-label="Period to show" value={period} onChange={(e) => setPeriod(e.target.value)}>
            {bid.periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
      </div>
      <dl className="mt-3">
        {r.steps.map((s, i) => (
          <div key={i} className={`grid grid-cols-[1fr_auto] gap-x-4 py-1.5 ${s.role === "result" ? "border-t border-ink font-semibold" : ""}`}>
            <dt className="text-[15px]">{s.label}<span className="block text-[13px] font-normal text-soft">{s.detail}</span></dt>
            <dd className="num text-right text-[15px]">{show(s)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
