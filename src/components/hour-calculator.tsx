"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { laborCell } from "@/lib/engine/calculate";
import { emptyBid, newLabor } from "@/lib/engine/new-bid";
import type { IndirectRates } from "@/lib/engine/types";
import { usd } from "@/lib/format";
import { NumberField } from "./fields";
import { Stack } from "./workspace/price-panel";

const FULL_YEAR = 2080;

/** The first question every new contractor has, answered with the real engine. */
export function HourCalculator({ example }: { example: IndirectRates }) {
  const [salary, setSalary] = useState(95_000);
  const [r, setR] = useState({ fringe: example.fringe, overheadCompany: example.overheadCompany, ga: example.ga });
  const [profit, setProfit] = useState(0.08);
  const cell = useMemo(() => {
    const bid = emptyBid("", { ...example, ...r });
    bid.terms = { ...bid.terms, profitLabor: profit };
    const line = newLabor(bid, "Example", { soc: null, pay: Math.round((salary / FULL_YEAR) * 100) / 100, hours: { p0: 1 } });
    return laborCell(line, bid.clins[0], bid.periods[0], 1, bid);
  }, [salary, r, profit, example]);
  const rate = (k: keyof typeof r, name: string) => <label className="label">{name}<NumberField kind="percent" max={500} label={name} className="field-small" value={r[k]} onChange={(v) => setR((x) => ({ ...x, [k]: v }))} /></label>;
  return (
    <section aria-labelledby="calc-h" className="panel p-5 shadow-[0_12px_40px_rgb(22_34_44/0.07)]">
      <h2 id="calc-h" className="text-lg">What do you need to bill for one person?</h2>
      <div className="mt-3 grid grid-cols-2 items-end gap-4">
        <label className="label">Their salary<NumberField kind="usd" digits={0} max={5_000_000} label="Yearly salary" className="text-lg font-semibold" value={salary} onChange={setSalary} /></label>
        <p><span className="block text-sm text-soft">Bill at least</span><strong className="num text-[1.9rem] leading-none tracking-tight" aria-live="polite">{usd(cell.rate ?? 0, 2)}</strong> <span className="text-soft">an hour</span></p>
      </div>
      <div className="mt-4"><Stack amounts={cell} digits={2} /></div>
      <fieldset className="mt-4 border-t border-line pt-3">
        <legend className="sr-only">Rates used</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{rate("fringe", "Fringe")}{rate("overheadCompany", "Overhead")}{rate("ga", "G&A")}<label className="label">Profit<NumberField kind="percent" max={500} label="Profit" className="field-small" value={profit} onChange={setProfit} /></label></div>
        <p className="mt-2 text-sm text-soft">These are example rates, on a {FULL_YEAR.toLocaleString("en-US")}-hour year. <Link href="/tools/rates">Work out your own</Link></p>
      </fieldset>
    </section>
  );
}
