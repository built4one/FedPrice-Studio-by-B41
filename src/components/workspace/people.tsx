"use client";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { estimatePay, newId, newLabor, renameLabor, spreadHours, yearlyHours } from "@/lib/engine/new-bid";
import type { LaborLine } from "@/lib/engine/types";
import { count, num, usd } from "@/lib/format";
import { readLaborTable, toLabor } from "@/lib/import-labor";
import { HEALTH_WELFARE } from "@/lib/reference/thresholds";
import { OCCUPATIONS, rangeFor, suggestedPay, WAGE_SOURCE } from "@/lib/reference/wages";
import { Choice, Dialog, NumberField, Tick } from "../fields";
import { Chevron } from "../icons";
import { Receipt } from "./receipt";
import type { BidStore } from "./store";

const JOBS = Object.entries(OCCUPATIONS).map(([soc, o]) => ({ soc, name: (o as { title: string }).title })).sort((a, b) => a.name.localeCompare(b.name));

export const patchLabor = (store: BidStore, id: string, fn: (l: LaborLine) => LaborLine, field?: string) => store.change((b) => ({ ...b, labor: b.labor.map((l) => (l.id === id ? fn(l) : l)) }), field && `${id}.${field}`);

export function People({ store, locked, open, setOpen }: { store: BidStore; locked: boolean; open: string | null; setOpen: (id: string | null) => void }) {
  const { bid, result, change } = store;
  const [title, setTitle] = useState("");
  const [paste, setPaste] = useState(false);
  const flagged = useMemo(() => new Set(store.checks.filter((c) => c.level !== "pass" && c.id !== "basis" && c.id !== "guessed-pay").flatMap((c) => c.lines)), [store.checks]);
  const many = new Set(bid.labor.map((l) => l.clinId)).size > 1;
  const add = () => {
    const names = title.split(",").map((t) => t.trim()).filter(Boolean);
    if (!names.length) return;
    change((b) => ({ ...b, labor: [...b.labor, ...names.map((t) => newLabor(b, t))] }));
    setTitle("");
  };
  return (
    <section aria-labelledby="people-h">
      <h2 id="people-h" className="text-2xl">Who does the work?</h2>
      <p className="mt-1 max-w-2xl text-soft">Add each role, what you pay an hour, and how many people. FedPrice turns that into the rate you bill.</p>

      {bid.labor.length > 0 && (
        <div className="panel mt-5 overflow-x-auto">
          <table className="rows w-full text-[15px]">
            <thead className="border-b border-line">
              <tr>
                <th scope="col" className="th">Role</th>
                <th scope="col" className="th">Pay an hour</th>
                <th scope="col" className="th">People</th>
                <th scope="col" className="th">Hours a year</th>
                <th scope="col" className="th">You bill</th>
                <th scope="col" className="th">Total price</th>
                <th scope="col" className="th"><span className="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody className="md:divide-y md:divide-line">
              {bid.labor.map((l) => {
                const out = result.lines.find((x) => x.id === l.id)!;
                const { perYear, steady } = yearlyHours(bid, l);
                const people = perYear / bid.terms.hoursPerYear;
                const first = bid.periods.find((p) => out.periods[p.id].rate) ?? bid.periods[0];
                const isOpen = open === l.id;
                const setHours = (h: number) => patchLabor(store, l.id, (x) => ({ ...x, hours: spreadHours(bid, h) }), "hours");
                return (
                  <Fragment key={l.id}>
                    <tr id={`line-${l.id}`} data-open={isOpen || undefined} className={flagged.has(l.id) ? "bg-warn-wash/50" : ""}>
                      <td className="td md:min-w-56 md:pl-2">
                        <input className="field field-small field-quiet font-semibold" aria-label="Role" value={l.title} disabled={locked} maxLength={160} onChange={(e) => patchLabor(store, l.id, (x) => renameLabor(bid, x, e.target.value), "title")} />
                        <p className="px-2 text-[13px] text-soft">
                          {l.who === "subcontractor" ? `Subcontractor${l.company ? `, ${l.company}` : ""}` : l.site === "government" ? "Your employee, Government site" : "Your employee, your site"}
                          {l.covered && ", wage determination"}
                          {many && `, CLIN ${bid.clins.find((c) => c.id === l.clinId)?.number ?? "?"}`}
                        </p>
                      </td>
                      <td className="td md:w-32" data-label={l.who === "subcontractor" ? "Their rate" : "Pay an hour"}>
                        <div className="text-right">
                          <NumberField kind="usd" label={`Hourly pay for ${l.title}`} className="field-small" disabled={locked} value={l.pay} onChange={(pay) => patchLabor(store, l.id, (x) => ({ ...x, pay, payOrigin: "yours" }), "pay")} />
                          {l.payOrigin !== "yours" && <p className="mt-0.5 text-[13px] text-warn">{l.payOrigin === "bls" ? "Market estimate" : l.payOrigin === "solicitation" ? "From solicitation" : "Needs a number"}</p>}
                        </div>
                      </td>
                      <td className="td md:w-24" data-label="People">
                        <NumberField digits={2} max={100000} label={`People for ${l.title}`} className="field-small" disabled={locked} value={Math.round(people * 100) / 100} onChange={(n) => setHours(n * bid.terms.hoursPerYear)} />
                      </td>
                      <td className="td md:w-28" data-label="Hours a year">
                        <div className="text-right">
                          <NumberField max={100_000_000} label={`Hours a year for ${l.title}`} className="field-small" disabled={locked} value={Math.round(perYear)} onChange={setHours} />
                          {!steady && <p className="mt-0.5 text-[13px] text-soft">Varies by period</p>}
                        </div>
                      </td>
                      <td className="td num text-right md:w-28 md:pt-3.5" data-label="You bill"><span title={first.name}>{usd(out.periods[first.id].rate ?? 0, 2)}</span></td>
                      <td className="td num text-right font-semibold md:w-32 md:pt-3.5" data-label="Total price">{usd(out.total.price)}</td>
                      <td className="td md:w-24 md:pr-4">
                        <button type="button" className="inline-flex min-h-9 items-center gap-1 text-[15px] font-semibold text-accent" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : l.id)}>
                          Details <Chevron open={isOpen} />
                        </button>
                      </td>
                    </tr>
                    {isOpen && <tr className="!border-t-0"><td colSpan={7} className="whole px-0 md:p-4 md:pt-0"><Details store={store} line={l} locked={locked} close={() => setOpen(null)} /></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!locked && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <form className="flex min-w-64 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <input className="field" aria-label="Role to add" placeholder="Role, such as Project manager" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={600} />
            <button className="btn" disabled={!title.trim()}>Add role</button>
          </form>
          <button type="button" className="btn btn-plain" onClick={() => setPaste(true)}>Paste from Excel</button>
        </div>
      )}
      <p className="mt-3 text-sm text-soft">New roles start with a market pay estimate from {WAGE_SOURCE}, adjusted for the state and brought up to date with wage growth.</p>
      <Dialog open={paste} onClose={() => setPaste(false)} title="Paste a labor table" wide><Paste store={store} close={() => setPaste(false)} /></Dialog>
    </section>
  );
}

function Paste({ store, close }: { store: BidStore; close: () => void }) {
  const [text, setText] = useState("");
  const roles = useMemo(() => readLaborTable(text), [text]);
  return (
    <div className="mt-3 grid gap-4">
      <p className="text-soft">Copy the rows from Excel, with the header row if there is one, and paste them here. FedPrice looks for the role, pay, number of people and hours. Yearly salaries become hourly pay.</p>
      <textarea className="field min-h-36 font-mono text-sm" autoFocus aria-label="Labor table" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Labor category\tPay\tHours\nProject manager\t62.50\t1880"} />
      {roles.length > 0 && (
        <div className="max-h-64 overflow-auto rounded-lg border border-line">
          <table className="w-full text-[15px]">
            <thead><tr><th scope="col" className="th">Role</th><th scope="col" className="th">Pay an hour</th><th scope="col" className="th">Hours</th></tr></thead>
            <tbody className="divide-y divide-line">
              {roles.map((r, i) => <tr key={i}><td className="td pl-4">{r.title}</td><td className="td num text-right">{r.pay ? usd(r.pay, 2) : "Market estimate"}</td><td className="td num pr-4 text-right">{r.hours.length ? r.hours.map((h) => num(h)).join(", ") : `${count(r.people ?? 1, "person", "people")}, full time`}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
      {text.trim() && !roles.length && <p className="text-warn">No roles found. Each row needs a role name and at least one number.</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-plain" onClick={close}>Cancel</button>
        <button type="button" className="btn" disabled={!roles.length} onClick={() => { store.change((b) => ({ ...b, labor: [...b.labor, ...roles.map((r) => toLabor(b, r))] })); close(); }}>Add {count(roles.length, "role")}</button>
      </div>
    </div>
  );
}

function Details({ store, line: l, locked, close }: { store: BidStore; line: LaborLine; locked: boolean; close: () => void }) {
  const { bid, change } = store;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), []);
  const patch = (fn: (x: LaborLine) => LaborLine, field?: string) => patchLabor(store, l.id, fn, field);
  const range = rangeFor(l, bid.basics.state);
  const setAside = bid.basics.setAside !== "none" && bid.basics.role === "prime";
  const sub = l.who === "subcontractor";
  return (
    <div ref={box} className="mt-3 grid gap-5 md:mt-0 xl:grid-cols-[1fr_minmax(290px,360px)]">
      <div className="grid content-start gap-4">
        <div className="flex flex-wrap gap-x-6 gap-y-4">
          <Choice label="Who does it" value={l.who} disabled={locked} onChange={(who) => patch((x) => ({ ...x, who, covered: who === "subcontractor" ? null : x.covered }))} options={[{ value: "employee", name: "Your employee" }, { value: "subcontractor", name: "Subcontractor" }]} />
          {!sub && <Choice label="Where they work" value={l.site} disabled={locked} onChange={(site) => patch((x) => estimatePay(bid, { ...x, site }))} options={[{ value: "company", name: "Your site or home" }, { value: "government", name: "Government site" }]} />}
          {bid.clins.length > 1 && (
            <label className="label">Line item
              <select className="field" disabled={locked} value={l.clinId} onChange={(e) => patch((x) => ({ ...x, clinId: e.target.value }))}>{bid.clins.map((c) => <option key={c.id} value={c.id}>{c.number} {c.title.slice(0, 40)}</option>)}</select>
            </label>
          )}
        </div>
        {sub && (
          <div className="grid gap-3">
            <label className="label max-w-sm">Company<input className="field" disabled={locked} value={l.company} maxLength={160} onChange={(e) => patch((x) => ({ ...x, company: e.target.value }), "company")} /></label>
            {setAside && <Tick checked={l.similarlySituated} disabled={locked} onChange={(v) => patch((x) => ({ ...x, similarlySituated: v }))}>This company has the same small-business status the set-aside requires, so its share doesn't count against your subcontracting limit</Tick>}
          </div>
        )}
        {!sub && (
          <div className="grid gap-3 rounded-lg border border-line p-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="label">Closest job in the wage data
                <select className="field" disabled={locked} value={l.soc ?? ""} onChange={(e) => patch((x) => estimatePay(bid, { ...x, soc: e.target.value || null }))}>
                  <option value="">None</option>
                  {JOBS.map((j) => <option key={j.soc} value={j.soc}>{j.name}</option>)}
                </select>
              </label>
              <label className="label">Experience
                <select className="field" disabled={locked} value={l.level} onChange={(e) => patch((x) => estimatePay(bid, { ...x, level: e.target.value as LaborLine["level"] }))}>
                  <option value="entry">Entry</option><option value="typical">Typical</option><option value="senior">Senior</option>
                </select>
              </label>
            </div>
            {range ? <PayBar pay={l.pay} low={range.low} middle={range.middle} high={range.high} place={l.site === "government" && bid.basics.state ? bid.basics.state : "National"} /> : <p className="text-sm text-soft">Pick the closest job to compare your pay with the market.</p>}
            {range && !locked && l.pay !== suggestedPay(range, l.level) && <button type="button" className="link-btn justify-self-start text-sm" onClick={() => patch((x) => ({ ...x, pay: suggestedPay(range, x.level), payOrigin: "bls" }))}>Use the market estimate, {usd(suggestedPay(range, l.level), 2)}</button>}
          </div>
        )}
        {!sub && (
          <div className="grid gap-3">
            <Tick checked={l.covered !== null} disabled={locked} onChange={(v) => patch((x) => ({ ...x, covered: v ? { occupation: x.title, wage: 0, healthWelfare: bid.clauses.some((c) => c.key === "sick-leave") ? HEALTH_WELFARE.withSickLeave : HEALTH_WELFARE.standard } : null }))}>
              This job is under a wage determination (Service Contract Labor Standards)
            </Tick>
            {l.covered && (
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="label">Job in the wage determination<input className="field" disabled={locked} value={l.covered.occupation} maxLength={160} onChange={(e) => patch((x) => ({ ...x, covered: { ...x.covered!, occupation: e.target.value } }), "occ")} /></label>
                <label className="label">Minimum wage for it<NumberField kind="usd" label="Minimum wage" disabled={locked} value={l.covered.wage} onChange={(wage) => patch((x) => ({ ...x, covered: { ...x.covered!, wage } }), "wage")} /></label>
                <label className="label">Health and welfare an hour<NumberField kind="usd" label="Health and welfare" disabled={locked} value={l.covered.healthWelfare} onChange={(healthWelfare) => patch((x) => ({ ...x, covered: { ...x.covered!, healthWelfare } }), "hw")} /></label>
              </div>
            )}
          </div>
        )}
        <fieldset>
          <legend className="text-sm font-semibold">Hours in each period</legend>
          <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {bid.periods.map((p) => <label key={p.id} className="grid gap-1 text-[13px] text-soft">{p.name}<NumberField label={`${p.name} hours`} className="field-small text-ink" disabled={locked} value={l.hours[p.id] ?? 0} onChange={(h) => patch((x) => ({ ...x, hours: { ...x.hours, [p.id]: h } }), `h${p.id}`)} /></label>)}
          </div>
        </fieldset>
        <label className="label">How did you get these hours?
          <textarea className="field min-h-24" disabled={locked} value={l.basis} maxLength={4000} placeholder="Example: 1,900 tickets a month at 20 minutes each is 633 hours, or four technicians." onChange={(e) => patch((x) => ({ ...x, basis: e.target.value }), "basis")} />
          <span className="text-[13px] text-soft">One or two sentences. This goes into your price narrative.</span>
        </label>
        {!locked && (
          <div className="flex gap-5">
            <button type="button" className="link-btn text-[15px]" onClick={() => change((b) => ({ ...b, labor: b.labor.flatMap((x) => (x.id === l.id ? [x, { ...x, id: newId("l"), title: `${x.title} (copy)` }] : [x])) }))}>Duplicate</button>
            <button type="button" className="link-btn text-[15px] !text-bad" onClick={() => { close(); change((b) => ({ ...b, labor: b.labor.filter((x) => x.id !== l.id) })); }}>Remove role</button>
          </div>
        )}
      </div>
      <Receipt bid={bid} result={store.result} lineId={l.id} />
    </div>
  );
}

/** Your pay against the middle half of the market. */
function PayBar({ pay, low, middle, high, place }: { pay: number; low: number; middle: number; high: number; place: string }) {
  const [from, to] = [Math.min(low, pay || low) * 0.85, Math.max(high, pay) * 1.1];
  const x = (n: number) => `${((n - from) / (to - from)) * 100}%`;
  return (
    <div>
      <p className="text-sm">Half of people in this job earn <strong className="num">{usd(low, 2)}</strong> to <strong className="num">{usd(high, 2)}</strong> an hour. <span className="text-soft">Middle {usd(middle, 2)}, {place}.</span></p>
      <div className="relative mt-3 h-6" aria-hidden>
        <span className="absolute inset-x-0 top-2.5 h-1 rounded bg-line" />
        <span className="absolute top-2 h-2 rounded bg-accent/35" style={{ left: x(low), right: `calc(100% - ${x(high)})` }} />
        <span className="absolute top-1.5 h-3 w-0.5 bg-accent" style={{ left: x(middle) }} />
        {pay > 0 && <span className="absolute top-1 size-4 -translate-x-1/2 rounded-full border-2 border-white bg-ink" style={{ left: x(pay) }} />}
      </div>
      {pay > 0 && <p className="text-[13px] text-soft"><span className="mr-1.5 inline-block size-2.5 rounded-full bg-ink" aria-hidden />Your pay, {usd(pay, 2)}</p>}
    </div>
  );
}
