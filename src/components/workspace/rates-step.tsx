"use client";
import Link from "next/link";
import type { Bid, IndirectRates } from "@/lib/engine/types";
import { laborCell } from "@/lib/engine/calculate";
import { newLabor } from "@/lib/engine/new-bid";
import { pct, usd } from "@/lib/format";
import { PLACEHOLDER_RATES } from "@/lib/rates/books";
import type { SavedRateSet } from "@/lib/rates/types";
import { PAY_GROWTH_SOURCE, RECENT_PAY_GROWTH } from "@/lib/reference/wages";
import { Choice, NumberField } from "../fields";
import { Stack } from "./price-panel";
import type { BidStore } from "./store";

const same = (a: IndirectRates, b: IndirectRates) => (["fringe", "overheadCompany", "overheadGovernment", "ga", "gaBase", "handling", "coveredPayroll"] as const).every((k) => a[k] === b[k]);

export function RatesStep({ store, locked, sets, demo }: { store: BidStore; locked: boolean; sets: SavedRateSet[]; demo: boolean }) {
  const { bid, change } = store;
  const r = bid.rates;
  const rate = (key: "fringe" | "overheadCompany" | "overheadGovernment" | "ga" | "handling" | "coveredPayroll", v: number) =>
    change((b) => ({ ...b, rates: { ...b.rates, [key]: v, setId: null, origin: b.rates.origin === "placeholder" ? "estimate" : b.rates.origin, name: b.rates.origin === "placeholder" ? "Typed for this bid" : /changed/.test(b.rates.name) || !b.rates.setId ? b.rates.name : `${b.rates.name}, changed here`.slice(0, 160) } }), `rates.${key}`);
  const term = (key: keyof Bid["terms"], v: number) => change((b) => ({ ...b, terms: { ...b.terms, [key]: v } }), `terms.${key}`);
  const source = sets.find((s) => s.id === r.setId);
  const outdated = source && !same(source.data.rates, r);
  return (
    <section aria-labelledby="rates-h">
      <h2 id="rates-h" className="text-2xl">Your rates and profit</h2>
      <p className="mt-1 max-w-2xl text-soft">Pay is only part of what an hour of work costs you. Fringe, overhead and G&amp;A cover the rest, and they stay the same on every bid. Profit is up to you.</p>

      {r.origin === "placeholder" && (
        <div className="mt-5 rounded-xl border border-[#e3c48f] bg-warn-wash p-4">
          <p className="font-semibold text-warn">These are placeholders, not your rates</p>
          <p className="mt-1 max-w-2xl text-[15px]">If you win at someone else&apos;s percentages you can lose money on every hour. It takes about ten minutes to work out your own from a profit and loss report, or from a few questions.</p>
          <Link className="btn mt-3" href={demo ? "/tools/rates" : "/rates/new"} target={demo ? undefined : "_blank"}>Work out my rates</Link>
        </div>
      )}
      {r.origin !== "placeholder" && !sets.length && <p className="mt-3 text-[15px]">Using <strong>{r.name}</strong>. <Link href={demo ? "/tools/rates" : "/rates/new"} target={demo ? undefined : "_blank"}>Work out your own</Link></p>}
      {sets.length > 0 && (
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="label min-w-64">Rates to use
            <select className="field" disabled={locked} value={source ? source.id : ""} onChange={(e) => { const s = sets.find((x) => x.id === e.target.value); if (s) change((b) => ({ ...b, rates: s.data.rates })); else if (e.target.value === "placeholder") change((b) => ({ ...b, rates: PLACEHOLDER_RATES })); }}>
              {!source && <option value="">{r.name}</option>}
              {sets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              {r.origin !== "placeholder" && <option value="placeholder">Placeholder rates</option>}
            </select>
          </label>
          {outdated && !locked && <p className="flex flex-wrap items-center gap-2 pb-1 text-[15px] text-warn">These rates were changed after you started this bid. <button type="button" className="btn btn-plain btn-small" onClick={() => change((b) => ({ ...b, rates: source.data.rates }))}>Use the new ones</button></p>}
        </div>
      )}

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1fr_340px]">
        <div className="grid gap-5">
          <div className="panel divide-y divide-line">
            <Row name="Fringe" help="Payroll taxes, health plan, retirement and paid leave" base="of pay"><NumberField kind="percent" label="Fringe rate" max={500} disabled={locked} value={r.fringe} onChange={(v) => rate("fringe", v)} /></Row>
            <Row name="Overhead, your site" help="Supporting your contract staff: workspace, tools, training, time between contracts" base="of pay and fringe"><NumberField kind="percent" label="Overhead rate at your site" max={500} disabled={locked} value={r.overheadCompany} onChange={(v) => rate("overheadCompany", v)} /></Row>
            <Row name="Overhead, Government site" help="Lower for many companies, because the Government provides the desk. Use the same number if you keep one rate" base="of pay and fringe"><NumberField kind="percent" label="Overhead rate at a Government site" max={500} disabled={locked} value={r.overheadGovernment} onChange={(v) => rate("overheadGovernment", v)} /></Row>
            <Row name="G&A" help="General and administrative: accounting, legal, insurance, head office, writing proposals" base={r.gaBase === "total_cost" ? "of all cost" : "of cost without materials and subs"}><NumberField kind="percent" label="G&A rate" max={500} disabled={locked} value={r.ga} onChange={(v) => rate("ga", v)} /></Row>
          </div>
          <div className="panel divide-y divide-line">
            <Row name="Profit on your people" help="8% to 10% is a common starting point. Cost-plus contracts have legal limits" base="of cost"><NumberField kind="percent" label="Profit on labor" max={500} disabled={locked} value={bid.terms.profitLabor} onChange={(v) => term("profitLabor", v)} /></Row>
            <Row name="Profit on subcontractors" help="Often lower than on your own people" base="of cost"><NumberField kind="percent" label="Profit on subcontractors" max={500} disabled={locked} value={bid.terms.profitSubs} onChange={(v) => term("profitSubs", v)} /></Row>
            <Row name="Profit on travel and materials" help="Left out on time-and-materials line items, where the Government doesn't allow it" base="of cost"><NumberField kind="percent" label="Profit on other costs" max={500} disabled={locked} value={bid.terms.profitCosts} onChange={(v) => term("profitCosts", v)} /></Row>
            <Row name="Pay growth each year" help={`Raises on each contract anniversary. ${pct(RECENT_PAY_GROWTH, 2)} is recent growth in the ${PAY_GROWTH_SOURCE}`} base="a year"><NumberField kind="percent" label="Yearly pay growth" max={100} disabled={locked} value={bid.terms.escalation} onChange={(v) => term("escalation", v)} /></Row>
            <Row name="Hours in a full-time year" help="After holidays, vacation and sick leave. 2,080 is every weekday with no time off" base="hours"><NumberField label="Hours in a full-time year" max={2600} disabled={locked} value={bid.terms.hoursPerYear} onChange={(v) => v > 0 && term("hoursPerYear", v)} /></Row>
          </div>
          <details className="panel">
            <summary className="px-4 py-3 font-semibold">More rate settings</summary>
            <div className="divide-y divide-line border-t border-line">
              <Row name="Material and subcontract handling" help="Some companies charge a small rate for buying and managing these. Leave at zero if you don't" base="of their cost"><NumberField kind="percent" label="Handling rate" max={500} disabled={locked} value={r.handling} onChange={(v) => rate("handling", v)} /></Row>
              <Row name="Payroll costs on covered workers" help="Payroll taxes, workers' compensation and paid leave for people under a wage determination, on top of their health and welfare" base="of pay"><NumberField kind="percent" label="Payroll costs on covered workers" max={500} disabled={locked} value={r.coveredPayroll} onChange={(v) => rate("coveredPayroll", v)} /></Row>
              <div className="px-4 py-3"><Choice label="What G&A is charged on" value={r.gaBase} disabled={locked} onChange={(gaBase) => change((b) => ({ ...b, rates: { ...b.rates, gaBase, setId: null } }))} options={[{ value: "total_cost", name: "Every cost" }, { value: "value_added", name: "All but materials and subs" }]} /></div>
              <div className="px-4 py-3"><Choice label="Where the rates come from" value={r.origin === "placeholder" ? "estimate" : r.origin} disabled={locked || r.origin === "placeholder"} onChange={(origin) => change((b) => ({ ...b, rates: { ...b.rates, origin } }))} options={[{ value: "estimate", name: "My own estimate" }, { value: "approved", name: "Approved by the Government" }]} /></div>
            </div>
          </details>
        </div>
        <OneHour bid={bid} />
      </div>
    </section>
  );
}

function Row({ name, help, base, children }: { name: string; help: string; base: string; children: React.ReactNode }) {
  return (
    <div className="grid items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_auto]">
      <div><p className="font-semibold">{name}</p><p className="text-sm text-soft">{help}</p></div>
      <div className="flex items-center gap-2"><div className="w-28">{children}</div><span className="w-28 text-[13px] text-soft">{base}</span></div>
    </div>
  );
}

/** One hour of the first employee, or a plain $50 example. */
function OneHour({ bid }: { bid: Bid }) {
  const line = bid.labor.find((l) => l.who === "employee" && l.pay > 0) ?? newLabor(bid, "Example", { pay: 50, soc: null });
  const p = bid.periods[0];
  const clin = bid.clins.find((c) => c.id === line.clinId) ?? bid.clins[0];
  const cell = laborCell({ ...line, hours: { [p.id]: 1 } }, clin, p, 1, bid);
  return (
    <div className="panel p-4 xl:sticky xl:top-4">
      <h3 className="font-semibold">One hour of {line.title === "Example" ? "work" : line.title}</h3>
      <p className="num mt-1 text-[15px]">You pay {usd(line.pay, 2)}. You bill <strong>{usd(cell.rate ?? 0, 2)}</strong>.</p>
      <div className="mt-3"><Stack amounts={cell} digits={2} /></div>
    </div>
  );
}
