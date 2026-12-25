"use client";
import { Fragment, useState } from "react";
import { newCost, spreadAmount, tripCost, yearlyHours } from "@/lib/engine/new-bid";
import { landed } from "@/lib/capture/quotes";
import { newQuotes, withQuotes } from "@/lib/capture/to-bid";
import type { Partner, Saved, SavedOpportunity } from "@/lib/capture/types";
import type { CostKind, CostLine, Trip } from "@/lib/engine/types";
import { count, pct, usd } from "@/lib/format";
import { STATE_CODES } from "@/lib/reader/scan";
import type { PerDiem } from "@/lib/server/per-diem";
import { NumberField, Problem, Tick } from "../fields";
import { Chevron } from "../icons";
import { Receipt } from "./receipt";
import { api, type BidStore } from "./store";

const KINDS: Record<CostKind, { name: string; add: string; title: string }> = {
  travel: { name: "Travel", add: "Travel", title: "Travel" },
  material: { name: "Materials", add: "Materials", title: "Materials" },
  equipment: { name: "Equipment", add: "Equipment", title: "Equipment" },
  software: { name: "Software", add: "Software", title: "Software licenses" },
  subcontract: { name: "Subcontract", add: "Subcontractor quote", title: "Subcontractor" },
  other: { name: "Other", add: "Something else", title: "Other cost" },
};
const NEW_TRIP: Trip = { city: "", state: "", trips: 1, people: 1, nights: 2, airfare: 450, ground: 120, lodging: 0, meals: 0, fiscalYear: null };

export function Costs({ store, locked, open, setOpen, from, partners }: { store: BidStore; locked: boolean; open: string | null; setOpen: (id: string | null) => void; from: SavedOpportunity | null; partners: Array<Saved<Partner>> }) {
  const { bid, result, change } = store;
  const waiting = from ? newQuotes(bid, from.doc) : [];
  const patch = (id: string, fn: (c: CostLine) => CostLine, field?: string) => change((b) => ({ ...b, costs: b.costs.map((c) => (c.id === id ? fn(c) : c)) }), field && `${id}.${field}`);
  const add = (kind: CostKind) => {
    const line = newCost(bid, kind, KINDS[kind].title, { clinId: (bid.clins.find((c) => kind === "travel" && /travel/i.test(c.title)) ?? bid.clins[0]).id, ...(kind === "travel" ? { trip: NEW_TRIP, amounts: spreadAmount(bid, tripCost(NEW_TRIP)) } : {}) });
    change((b) => ({ ...b, costs: [...b.costs, line] }));
    setOpen(line.id);
  };
  return (
    <section aria-labelledby="costs-h">
      <h2 id="costs-h" className="text-2xl">What else will it cost?</h2>
      <p className="mt-1 max-w-2xl text-soft">Travel, materials, software and subcontractors who gave you a fixed price. Enter what each one costs you. Subcontractors who bill by the hour go in the People step.</p>
      {from && waiting.length > 0 && !locked && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-wash p-4">
          <p className="min-w-60 flex-1 text-[15px]"><strong>{waiting.length === 1 ? `You picked a quote from ${waiting[0].company || "a supplier"} that isn't in this price.` : `You picked ${waiting.length} quotes that aren't in this price.`}</strong> {usd(waiting.reduce((t, q) => t + landed(q), 0), 2)}</p>
          <button type="button" className="btn btn-small" onClick={() => change((b) => withQuotes(b, from.doc, partners))}>Add {waiting.length === 1 ? "it" : "them"}</button>
        </div>
      )}
      {bid.costs.length > 0 && (
        <div className="panel mt-5 overflow-x-auto">
          <table className="rows w-full text-[15px]">
            <thead className="border-b border-line">
              <tr><th scope="col" className="th">Item</th><th scope="col" className="th">Cost to you a year</th><th scope="col" className="th">Total price</th><th scope="col" className="th"><span className="sr-only">Details</span></th></tr>
            </thead>
            <tbody className="md:divide-y md:divide-line">
              {bid.costs.map((c) => {
                const out = result.lines.find((x) => x.id === c.id)!;
                const { perYear, steady } = yearlyHours(bid, { hours: c.amounts });
                const isOpen = open === c.id;
                return (
                  <Fragment key={c.id}>
                    <tr id={`line-${c.id}`} data-open={isOpen || undefined}>
                      <td className="td md:min-w-64 md:pl-2">
                        <input className="field field-small field-quiet font-semibold" aria-label="Item" disabled={locked} value={c.title} maxLength={200} onChange={(e) => patch(c.id, (x) => ({ ...x, title: e.target.value }), "title")} />
                        <p className="px-2 text-[13px] text-soft">{KINDS[c.kind].name}{c.fixedByGovernment && ", amount set by the Government"}{bid.clins.length > 1 && `, CLIN ${bid.clins.find((x) => x.id === c.clinId)?.number ?? "?"}`}</p>
                      </td>
                      <td className="td md:w-44" data-label="Cost to you a year">
                        <div className="text-right">
                          <NumberField kind="usd" label={`Yearly cost of ${c.title}`} className="field-small" disabled={locked || c.trip !== null} value={Math.round(perYear * 100) / 100} onChange={(v) => patch(c.id, (x) => ({ ...x, amounts: spreadAmount(bid, v) }), "amount")} />
                          {!steady && <p className="mt-0.5 text-[13px] text-soft">Varies by period</p>}
                        </div>
                      </td>
                      <td className="td num text-right font-semibold md:w-36 md:pt-3.5" data-label="Total price">{usd(out.total.price)}</td>
                      <td className="td md:w-24 md:pr-4"><button type="button" className="inline-flex min-h-9 items-center gap-1 text-[15px] font-semibold text-accent" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)}>Details <Chevron open={isOpen} /></button></td>
                    </tr>
                    {isOpen && (
                      <tr className="!border-t-0"><td colSpan={4} className="whole px-0 md:p-4 md:pt-0">
                        <Details store={store} line={c} locked={locked} patch={(fn, field) => patch(c.id, fn, field)} remove={() => { setOpen(null); change((b) => ({ ...b, costs: b.costs.filter((x) => x.id !== c.id) })); }} />
                      </td></tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!locked && (
        <div className="mt-4">
          <p className="text-sm font-semibold">Add a cost</p>
          <div className="mt-1.5 flex flex-wrap gap-2">{(Object.keys(KINDS) as CostKind[]).map((k) => <button key={k} type="button" className="btn btn-plain btn-small" onClick={() => add(k)}>{KINDS[k].add}</button>)}</div>
        </div>
      )}
      {!bid.costs.length && <p className="mt-4 text-soft">Nothing else to buy? That is fine. Go on to the next step.</p>}
    </section>
  );
}

function Details({ store, line: c, locked, patch, remove }: { store: BidStore; line: CostLine; locked: boolean; patch: (fn: (c: CostLine) => CostLine, field?: string) => void; remove: () => void }) {
  const { bid } = store;
  const setAside = bid.basics.setAside !== "none" && bid.basics.role === "prime";
  return (
    <div className="mt-3 grid gap-5 md:mt-0 xl:grid-cols-[1fr_minmax(290px,360px)]">
      <div className="grid content-start gap-4">
        {c.kind === "travel" && (c.trip ? <TripForm store={store} line={c} locked={locked} patch={patch} /> : !locked && <button type="button" className="link-btn justify-self-start text-[15px]" onClick={() => patch((x) => ({ ...x, trip: NEW_TRIP, amounts: spreadAmount(bid, tripCost(NEW_TRIP)) }))}>Work it out from trips</button>)}
        <div className="flex flex-wrap gap-4">
          <label className="label">Kind
            <select className="field" disabled={locked} value={c.kind} onChange={(e) => patch((x) => ({ ...x, kind: e.target.value as CostKind, trip: e.target.value === "travel" ? x.trip : null }))}>{(Object.keys(KINDS) as CostKind[]).map((k) => <option key={k} value={k}>{KINDS[k].name}</option>)}</select>
          </label>
          {bid.clins.length > 1 && (
            <label className="label">Line item
              <select className="field" disabled={locked} value={c.clinId} onChange={(e) => patch((x) => ({ ...x, clinId: e.target.value }))}>{bid.clins.map((x) => <option key={x.id} value={x.id}>{x.number} {x.title.slice(0, 40)}</option>)}</select>
            </label>
          )}
          {c.kind === "subcontract" && <label className="label min-w-56 flex-1">Company<input className="field" disabled={locked} value={c.company} maxLength={160} onChange={(e) => patch((x) => ({ ...x, company: e.target.value }), "company")} /></label>}
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">Cost to you in each period</legend>
          <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {bid.periods.map((p) => <label key={p.id} className="grid gap-1 text-[13px] text-soft">{p.name}<NumberField kind="usd" label={`${p.name} cost`} className="field-small text-ink" disabled={locked || c.trip !== null} value={c.amounts[p.id] ?? 0} onChange={(v) => patch((x) => ({ ...x, amounts: { ...x.amounts, [p.id]: v } }), `a${p.id}`)} /></label>)}
          </div>
        </fieldset>
        <div className="grid gap-2.5">
          <Tick checked={c.escalate} disabled={locked || c.fixedByGovernment} onChange={(v) => patch((x) => ({ ...x, escalate: v }))}>Prices go up {pct(bid.terms.escalation, 2)} a year. Leave this off if the quote already covers later years</Tick>
          <Tick checked={c.fixedByGovernment} disabled={locked} onChange={(v) => patch((x) => ({ ...x, fixedByGovernment: v, escalate: v ? false : x.escalate }))}>The solicitation tells everyone to use this exact amount, so add nothing to it</Tick>
          {c.kind === "subcontract" && setAside && <Tick checked={c.similarlySituated} disabled={locked} onChange={(v) => patch((x) => ({ ...x, similarlySituated: v }))}>This company has the same small-business status the set-aside requires</Tick>}
        </div>
        <label className="label">Where does this number come from?
          <textarea className="field min-h-20" disabled={locked} value={c.basis} maxLength={4000} placeholder="Example: Written quote from the vendor, dated March 3, for eight users." onChange={(e) => patch((x) => ({ ...x, basis: e.target.value }), "basis")} />
        </label>
        {!locked && <button type="button" className="link-btn justify-self-start text-[15px] !text-bad" onClick={remove}>Remove</button>}
      </div>
      <Receipt bid={bid} result={store.result} lineId={c.id} />
    </div>
  );
}

function TripForm({ store, line, locked, patch }: { store: BidStore; line: CostLine; locked: boolean; patch: (fn: (c: CostLine) => CostLine, field?: string) => void }) {
  const { bid } = store;
  const t = line.trip!;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (part: Partial<Trip>, field?: string) => patch((x) => {
    const trip = { ...x.trip!, ...part };
    return { ...x, trip, amounts: spreadAmount(bid, tripCost(trip)) };
  }, field);
  const lookUp = async () => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const q = new URLSearchParams({ city: t.city, state: t.state, ...(bid.basics.startDate ? { date: bid.basics.startDate } : {}) });
      const r = await api<PerDiem>(`/api/per-diem?${q}`);
      set({ lodging: r.lodging, meals: r.meals, fiscalYear: r.fiscalYear });
      setNote(`${r.standard ? "No special rate for this place, so this is the national standard rate" : `GSA rates for ${r.city}, ${r.state}`}, fiscal year ${r.fiscalYear}. Lodging is the highest month of the year.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const number = (key: "trips" | "people" | "nights", name: string) => <label className="label">{name}<NumberField label={name} max={10000} disabled={locked} value={t[key]} onChange={(v) => set({ [key]: v }, key)} /></label>;
  const money = (key: "airfare" | "ground" | "lodging" | "meals", name: string) => <label className="label">{name}<NumberField kind="usd" digits={0} label={name} max={100000} disabled={locked} value={t[key]} onChange={(v) => set({ [key]: v, ...(key === "lodging" || key === "meals" ? { fiscalYear: null } : {}) }, key)} /></label>;
  return (
    <div className="grid gap-3 rounded-lg border border-line p-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_110px_auto] sm:items-end">
        <label className="label">City<input className="field" disabled={locked} value={t.city} maxLength={80} onChange={(e) => set({ city: e.target.value, fiscalYear: null }, "city")} /></label>
        <label className="label">State<select className="field" disabled={locked} value={t.state} onChange={(e) => set({ state: e.target.value, fiscalYear: null })}><option value="">Pick</option>{STATE_CODES.map((s) => <option key={s}>{s}</option>)}</select></label>
        {!locked && <button type="button" className="btn btn-plain" disabled={busy || !t.city.trim() || !t.state} onClick={lookUp}>{busy ? "Looking…" : "Look up GSA rates"}</button>}
      </div>
      {error && <Problem>{error}</Problem>}
      <div className="grid grid-cols-3 gap-3">{number("trips", "Trips a year")}{number("people", "People")}{number("nights", "Nights")}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{money("airfare", "Airfare each")}{money("ground", "Ground each")}{money("lodging", "Lodging a night")}{money("meals", "Meals a day")}</div>
      <p className="text-sm">{count(t.trips || 0, "trip")} × {count(t.people || 0, "person", "people")} = <strong className="num">{usd(tripCost(t))}</strong> a year. <span className="text-soft">Meals are paid at 75% on the first and last day.{note ? ` ${note}` : t.fiscalYear ? ` Lodging and meals are GSA rates for fiscal year ${t.fiscalYear}.` : ""}</span></p>
      {!locked && <button type="button" className="link-btn justify-self-start text-sm" onClick={() => patch((x) => ({ ...x, trip: null }))}>Type the yearly cost instead</button>}
    </div>
  );
}
