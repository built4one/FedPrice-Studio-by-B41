"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { checkQuestionFiles, type TargetQuestion, type TargetRange } from "@/lib/addons/ptw/contract";
import { newId, setPeriods } from "@/lib/engine/new-bid";
import { levers } from "@/lib/engine/solve";
import type { Bid, Period, Result, Target } from "@/lib/engine/types";
import { count, pct, shortDate, usd } from "@/lib/format";
import { TYPES } from "@/lib/reader/proposal";
import { NumberField, Problem } from "../fields";
import { api, type BidStore } from "./store";
import type { Reading } from "./solicitation";

export function PriceStep({ store, locked, ptw, signedIn, reading }: { store: BidStore; locked: boolean; ptw: boolean; signedIn: boolean; reading: Reading | null }) {
  return (
    <section aria-labelledby="price-h">
      <h2 id="price-h" className="text-2xl">Your price</h2>
      <p className="mt-1 max-w-2xl text-soft">The price schedule by line item and period. Rename line items, change how they are paid, or add periods here.</p>
      <Schedule store={store} locked={locked} />
      <TargetPanel store={store} locked={locked} ptw={ptw} signedIn={signedIn} reading={reading} />
      <Elements bid={store.bid} result={store.result} />
    </section>
  );
}

function Schedule({ store, locked }: { store: BidStore; locked: boolean }) {
  const { bid, result: r, change } = store;
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const clin = (id: string, part: Partial<Bid["clins"][number]>, field?: string) => change((b) => ({ ...b, clins: b.clins.map((c) => (c.id === id ? { ...c, ...part } : c)) }), field && `${id}.${field}`);
  const used = (id: string) => [...bid.labor, ...bid.costs].filter((l) => l.clinId === id).length;
  const copy = async () => {
    const head = ["Labor category", ...bid.periods.flatMap((p) => [`${p.name} hours`, `${p.name} rate`, `${p.name} price`])];
    const rows = r.lines.filter((l) => l.kind === "labor").map((l) => [l.title, ...bid.periods.flatMap((p) => { const c = l.periods[p.id]; return [c.hours, (c.rate ?? 0).toFixed(2), c.price.toFixed(2)]; })]);
    // Tabs and line breaks inside a title would shift the columns when pasted.
    await navigator.clipboard.writeText([head, ...rows].map((x) => x.map((c) => String(c).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n")).then(() => setCopied(true), () => setCopied(false));
    setTimeout(() => setCopied(false), 2500);
  };
  return (
    <>
      <div className="panel mt-5 overflow-x-auto">
        <table className="rows w-full text-[15px]">
          <thead className="border-b border-line">
            <tr>
              <th scope="col" className="th">Line item</th>
              {bid.periods.map((p) => <th key={p.id} scope="col" className="th min-w-24 text-balance">{p.name}<span className="block font-normal whitespace-nowrap">{count(p.months, "month")}</span></th>)}
              <th scope="col" className="th pr-4">Total</th>
            </tr>
          </thead>
          <tbody className="md:divide-y md:divide-line">
            {bid.clins.map((c) => (
              <tr key={c.id}>
                <td className="td md:min-w-60 md:pl-2">
                  <div className="flex">
                    <input className="field field-small field-quiet !w-16 font-semibold" aria-label="Line item number" disabled={locked} maxLength={20} value={c.number} onChange={(e) => clin(c.id, { number: e.target.value }, "number")} />
                    <textarea className="field field-small field-quiet [field-sizing:content] !min-h-0 resize-none !py-1.5 !leading-snug" rows={1} aria-label="Line item title" disabled={locked} maxLength={200} value={c.title} onChange={(e) => clin(c.id, { title: e.target.value.replace(/\n/g, " ") }, "title")} />
                  </div>
                  <div className="flex items-center pl-14">
                    <select className="field field-small field-quiet !min-h-8 !w-auto text-soft" aria-label={`How line item ${c.number} is paid`} disabled={locked} value={c.type} onChange={(e) => clin(c.id, { type: e.target.value as Bid["clins"][number]["type"] })}>{Object.entries(TYPES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
                    {!locked && bid.clins.length > 1 && used(c.id) === 0 && <button type="button" className="link-btn px-2 text-sm !text-bad" onClick={() => change((b) => ({ ...b, clins: b.clins.filter((x) => x.id !== c.id) }))}>Remove</button>}
                  </div>
                </td>
                {bid.periods.map((p) => <td key={p.id} data-label={p.name} className="td num text-right whitespace-nowrap md:pt-3">{usd(r.clins[c.id].periods[p.id].price)}</td>)}
                <td data-label="Total" className="td num text-right font-semibold whitespace-nowrap md:pt-3 md:pr-4">{usd(r.clins[c.id].total.price)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-ink/60 font-semibold">
            <tr>
              <td className="td md:py-3 md:pl-4">All line items</td>
              {bid.periods.map((p) => <td key={p.id} data-label={p.name} className="td num text-right whitespace-nowrap md:py-3">{usd(r.periods[p.id].price)}</td>)}
              <td data-label="Total" className="td num text-right whitespace-nowrap md:py-3 md:pr-4">{usd(r.total.price)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {!locked && <button type="button" className="btn btn-plain btn-small" onClick={() => change((b) => ({ ...b, clins: [...b.clins, { id: newId("c"), number: String(b.clins.length + 1).padStart(4, "0"), title: "New line item", type: "ffp" }] }))}>Add line item</button>}
        {!locked && <button type="button" className="btn btn-plain btn-small" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? "Done with periods" : "Change periods"}</button>}
        {bid.labor.length > 0 && <button type="button" className="btn btn-plain btn-small" onClick={copy}>{copied ? "Copied" : "Copy rates for the Government's template"}</button>}
      </div>
      {editing && !locked && <Periods store={store} />}
    </>
  );
}

function Periods({ store }: { store: BidStore }) {
  const { bid, change } = store;
  const put = (periods: Period[], key?: string) => change((b) => setPeriods(b, periods), key);
  const patch = (id: string, part: Partial<Period>, field: string) => put(bid.periods.map((p) => (p.id === id ? { ...p, ...part } : p)), `${id}.${field}`);
  const extension = bid.periods.some((p) => p.kind === "extension");
  const addOption = () => {
    const at = bid.periods.findIndex((p) => p.kind === "extension");
    const n = bid.periods.filter((p) => p.kind === "option").length + 1;
    const next: Period = { id: newId("p"), name: `Option year ${n}`, kind: "option", months: 12 };
    put(at < 0 ? [...bid.periods, next] : [...bid.periods.slice(0, at), next, ...bid.periods.slice(at)]);
  };
  return (
    <div className="panel mt-3 p-4">
      <ul className="grid gap-2">
        {bid.periods.map((p, i) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2">
            <input className="field field-small !w-52" aria-label="Period name" maxLength={80} value={p.name} onChange={(e) => patch(p.id, { name: e.target.value }, "name")} />
            <div className="w-20"><NumberField label={`Months in ${p.name}`} className="field-small" digits={1} max={120} value={p.months} onChange={(m) => m > 0 && patch(p.id, { months: m }, "months")} /></div>
            <span className="text-sm text-soft">months</span>
            {i > 0 && <button type="button" className="link-btn text-sm !text-bad" onClick={() => put(bid.periods.filter((x) => x.id !== p.id))}>Remove</button>}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {bid.periods.length < 15 && <button type="button" className="btn btn-plain btn-small" onClick={addOption}>Add option year</button>}
        {!extension && <button type="button" className="btn btn-plain btn-small" onClick={() => put([...bid.periods, { id: newId("p"), name: "Six-month extension", kind: "extension", months: 6 }])}>Add six-month extension (FAR 52.217-8)</button>}
      </div>
      <p className="mt-2 text-sm text-soft">Hours and costs keep the same yearly level when a period changes length.</p>
    </div>
  );
}

function TargetPanel({ store, locked, ptw, signedIn, reading }: { store: BidStore; locked: boolean; ptw: boolean; signedIn: boolean; reading: Reading | null }) {
  const { bid, result, change } = store;
  const t = bid.target;
  const goal = t?.amount ?? 0;
  const gap = goal ? goal - result.total.price : 0;
  const options = useMemo(() => (goal > 0 && result.total.price > 0 && Math.abs(gap) >= 1 ? levers(bid, goal) : []), [bid, goal, gap, result.total.price]);
  const put = (target: Target | null, key?: string) => change((b) => ({ ...b, target }), key);
  return (
    <div className="panel mt-8 p-4 sm:p-5">
      <h3 className="text-lg">Get to a target</h3>
      <p className="mt-1 max-w-2xl text-[15px] text-soft">Have a number you need to hit? Enter it to see what each change would take on its own, and what it would cost you.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="label w-52">Target price<NumberField kind="usd" digits={0} blank="$" label="Target price" disabled={locked} value={goal} onChange={(v) => put(v > 0 ? { ...(t ?? { low: null, high: null, origin: "typed", note: "", asOf: null, url: null }), amount: v } : t && t.origin === "ptw" ? { ...t, amount: null } : null, "target")} /></label>
        {goal > 0 && <p className="num pb-2 text-[15px]">{Math.abs(gap) < 1 ? "You are there." : <>You are <strong>{usd(Math.abs(gap))}</strong> ({pct(Math.abs(gap) / goal)}) {gap < 0 ? "over" : "under"}.</>}</p>}
      </div>
      {options.length > 0 && (
        <ul className="mt-4 grid gap-3 lg:grid-cols-2">
          {options.map((o) => (
            <li key={o.id} className="flex flex-col rounded-lg border border-line p-3">
              <p className="font-semibold">{o.name}</p>
              <p className="text-[15px]">{o.change}</p>
              <p className="mt-1 text-sm text-soft">{o.consequence}</p>
              <p className="num mt-2 text-sm">{o.reaches ? "" : <strong className="text-warn">Not enough alone. </strong>}Price {usd(o.price)}, profit {usd(o.profit)} ({pct(o.profitRate)})</p>
              {!locked && <button type="button" className="btn btn-plain btn-small mt-3 self-start" onClick={() => change((b) => ({ ...o.bid, target: b.target }))}>Do this</button>}
            </li>
          ))}
        </ul>
      )}
      {ptw ? <PriceToWin store={store} locked={locked} signedIn={signedIn} reading={reading} /> : (
        <p className="mt-4 border-t border-line pt-3 text-sm text-soft">Not sure what target to aim for? The <Link href="/add-ons">Price to Win add-on</Link> estimates it from past awards.</p>
      )}
    </div>
  );
}

function PriceToWin({ store, locked, signedIn, reading }: { store: BidStore; locked: boolean; signedIn: boolean; reading: Reading | null }) {
  const { bid, result, change } = store;
  const [files, setFiles] = useState<File[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [empty, setEmpty] = useState<TargetRange | null>(null);
  const t = bid.target?.origin === "ptw" ? bid.target : null;
  const chosen = files ?? reading?.originals ?? [];
  const ask = async () => {
    const problem = checkQuestionFiles(chosen);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    setEmpty(null);
    const b = bid.basics;
    // Hours and purchases only. Pay, rates, profit and the price stay here.
    const question: TargetQuestion = { title: b.title, solicitation: b.solicitation, agency: b.agency, naics: b.naics, state: b.state, setAside: b.setAside, hours: result.total.hours || null, nonLabor: bid.costs.length ? bid.costs.reduce((s, c) => s + bid.periods.reduce((x, p) => x + (c.amounts[p.id] ?? 0), 0), 0) : null };
    const form = new FormData();
    form.set("question", JSON.stringify(question));
    chosen.forEach((f) => form.append("files", f));
    try {
      const r = await api<TargetRange>("/api/ptw", "POST", form);
      if (r.target === null) setEmpty(r);
      else change((x) => ({ ...x, target: { amount: r.target, low: r.low, high: r.high, origin: "ptw", note: `From ${r.source}${r.confidence ? ` (${r.confidence} evidence)` : ""}. ${r.summary}`.slice(0, 1000), asOf: r.asOf, url: r.url } }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 border-t border-line pt-4">
      <p className="font-semibold">Price to Win <span className="ml-1 rounded bg-wash px-1.5 py-0.5 text-[13px] font-semibold text-accent">Add-on</span></p>
      {t && t.low !== null && t.high !== null ? (
        <>
          <RangeBar low={t.low} target={t.amount} high={t.high} price={result.total.price} />
          <p className="mt-2 text-[15px]">{t.note}</p>
          <p className="text-sm text-soft">{t.asOf && `As of ${shortDate(t.asOf)}. `}{t.url && <a href={t.url} target="_blank" rel="noreferrer">Open the full analysis</a>}</p>
        </>
      ) : (
        <p className="mt-1 max-w-2xl text-[15px] text-soft">Estimates what is likely to win from past awards. It gets the solicitation, your total hours and your travel and materials total. It never gets your pay, your rates or your price. Don&apos;t use it on controlled information (CUI) unless your company allows it.</p>
      )}
      {empty && <p role="status" className="mt-2 rounded-lg bg-warn-wash px-3 py-2 text-[15px]">Not enough evidence for a number yet. {empty.summary} {empty.url && <a href={empty.url} target="_blank" rel="noreferrer">See what it found</a>}</p>}
      {error && <div className="mt-2"><Problem>{error}</Problem></div>}
      {!signedIn ? <p className="mt-2 text-[15px]">Sign in to use this add-on.</p> : !locked && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-plain" disabled={busy || !chosen.length} onClick={ask}>{busy ? "Asking…" : t ? "Ask again" : "Ask for a range"}</button>
          <label className="link-btn cursor-pointer text-[15px]">{chosen.length ? `Sending ${count(chosen.length, "file")}. Change` : "Choose the solicitation files"}<input type="file" multiple accept=".pdf,.docx,.xlsx,.zip" className="sr-only" onChange={(e) => setFiles([...(e.target.files ?? [])])} /></label>
        </div>
      )}
    </div>
  );
}

function RangeBar({ low, target, high, price }: { low: number; target: number | null; high: number; price: number }) {
  const [from, to] = [Math.min(low, price) * 0.96, Math.max(high, price) * 1.04];
  const x = (n: number) => `${((n - from) / (to - from)) * 100}%`;
  const where = price < low ? `${usd(low - price)} below the range` : price > high ? `${usd(price - high)} above the range` : "inside the range";
  return (
    <div className="mt-3">
      <div className="relative h-7" aria-hidden>
        <span className="absolute inset-x-0 top-3 h-1 rounded bg-line" />
        <span className="absolute top-2 h-3 rounded bg-accent/35" style={{ left: x(low), right: `calc(100% - ${x(high)})` }} />
        {target !== null && <span className="absolute top-1 h-5 w-0.5 bg-accent" style={{ left: x(target) }} />}
        <span className="absolute top-1.5 size-4 -translate-x-1/2 rounded-full border-2 border-white bg-ink" style={{ left: x(price) }} />
      </div>
      <p className="num text-[15px]">Likely to win at <strong>{usd(low)}</strong> to <strong>{usd(high)}</strong>. Your price is {where}.</p>
    </div>
  );
}

const ELEMENTS: Array<[string, (a: Result["total"]) => number]> = [["Pay", (a) => a.pay], ["Fringe", (a) => a.fringe], ["Overhead", (a) => a.overhead], ["Subcontractors", (a) => a.subs], ["Travel", (a) => a.travel], ["Materials, equipment and software", (a) => a.materials], ["Other", (a) => a.other], ["Handling", (a) => a.handling], ["G&A", (a) => a.ga], ["Total cost", (a) => a.cost], ["Profit", (a) => a.profit], ["Price", (a) => a.price]];

function Elements({ bid, result: r }: { bid: Bid; result: Result }) {
  if (r.total.price <= 0) return null;
  const rows = ELEMENTS.filter(([, of]) => Math.abs(of(r.total)) >= 0.5);
  return (
    <details className="panel mt-5">
      <summary className="px-4 py-3 font-semibold">Cost by kind and period</summary>
      <div className="overflow-x-auto border-t border-line">
        <table className="w-full text-[15px]">
          <thead><tr><th scope="col" className="th">Kind of cost</th>{bid.periods.map((p) => <th key={p.id} scope="col" className="th whitespace-nowrap">{p.name}</th>)}<th scope="col" className="th pr-4">Total</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map(([name, of]) => (
              <tr key={name} className={name === "Total cost" || name === "Price" ? "font-semibold" : ""}>
                <td className="td pl-4 whitespace-nowrap">{name}</td>
                {bid.periods.map((p) => <td key={p.id} className="td num text-right whitespace-nowrap">{usd(of(r.periods[p.id]))}</td>)}
                <td className="td num pr-4 text-right whitespace-nowrap">{usd(of(r.total))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
