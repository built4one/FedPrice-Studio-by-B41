"use client";
import { useState } from "react";
import { today } from "@/lib/capture/plan";
import { landed, mailto, requestFor } from "@/lib/capture/quotes";
import { Partner, type Opportunity, type QuoteRow, type Saved } from "@/lib/capture/types";
import { usd } from "@/lib/format";
import { Choice, Dialog, NumberField, Problem, Tick } from "../fields";
import type { Me } from "./data";

interface Props {
  start: QuoteRow | null;
  opportunity: Opportunity;
  partners: Array<Saved<Partner>>;
  me: Me;
  /** Asks who is writing, for people without an account. */
  onMe: ((me: Me) => Promise<void>) | null;
  onClose: () => void;
  onSave: (q: QuoteRow) => void;
  onAddPartner: (p: Partner) => Promise<string>;
}
export function QuoteForm(props: Props) {
  return <Dialog open={props.start !== null} onClose={props.onClose} title={props.start?.company || "Ask for a quote"} wide>{props.start && <Form {...props} start={props.start} />}</Dialog>;
}

function Form({ start, opportunity, partners, me: signer, onMe, onClose, onSave, onAddPartner }: Props & { start: QuoteRow }) {
  const [q, setQ] = useState(start);
  const [me, setMe] = useState(signer);
  const [keep, setKeep] = useState(false);
  const [named, setNamed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [step, setStep] = useState<"ask" | "price">(start.askedOn || start.unitPrice ? "price" : "ask");
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<QuoteRow>) => { setQ((x) => ({ ...x, ...patch })); setCopied(false); };
  const request = requestFor(q, opportunity, me, named);
  const asked = () => q.askedOn ?? today();
  const save = async (over: Partial<QuoteRow> = {}) => {
    let next = { ...q, ...over };
    try {
      if (keep && !next.partnerId && next.company.trim()) next = { ...next, partnerId: await onAddPartner(Partner.parse({ company: next.company.trim(), email: next.email })) };
      if (onMe && (me.name !== signer.name || me.company !== signer.company)) await onMe(me);
      onSave(next);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const sub = q.kind === "subcontract";
  return (
    <form className="mt-4 grid gap-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Choice label="What are you doing?" value={step} onChange={setStep} options={[{ value: "ask", name: "Asking for a price" }, { value: "price", name: "Entering their price" }]} />
      <div className="grid gap-4 sm:grid-cols-2">
        {partners.length > 0 && <label className="label sm:col-span-2">Who?<select className="field" value={q.partnerId ?? ""} onChange={(e) => { const p = partners.find((x) => x.id === e.target.value); set(p ? { partnerId: p.id, company: p.doc.company, email: p.doc.email } : { partnerId: null }); }}><option value="">Someone new</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.doc.company}{p.doc.does && `, ${p.doc.does.slice(0, 50)}`}</option>)}</select></label>}
        {!q.partnerId && <><label className="label">Company<input className="field" maxLength={160} value={q.company} onChange={(e) => set({ company: e.target.value })} /></label><label className="label">Email<input className="field" type="email" maxLength={160} value={q.email} onChange={(e) => set({ email: e.target.value })} /></label>
          {q.company.trim() && <div className="sm:col-span-2"><Tick checked={keep} onChange={setKeep}>Keep them in my partners for next time</Tick></div>}</>}
        <label className="label">Kind<select className="field" value={q.kind} onChange={(e) => set({ kind: e.target.value as QuoteRow["kind"], ...(e.target.value === "subcontract" ? { every: "year" as const, quantity: 1, unit: "" } : {}) })}><option value="material">Materials or products</option><option value="equipment">Equipment</option><option value="software">Software</option><option value="subcontract">Subcontracted work</option><option value="other">Something else</option></select></label>
        <label className="label">Quote due back<input className="field" type="date" value={q.dueBack ?? ""} onChange={(e) => set({ dueBack: e.target.value || null })} /></label>
        <label className="label sm:col-span-2">{sub ? "The work you need them to do" : "What you need, with part numbers and specs"}<textarea className="field" rows={3} maxLength={2000} value={q.what} onChange={(e) => set({ what: e.target.value })} /></label>
        {!sub && <><label className="label">Quantity<NumberField label="Quantity" digits={2} value={q.quantity} max={1e9} onChange={(quantity) => set({ quantity })} /></label><label className="label">Unit<input className="field" maxLength={30} value={q.unit} placeholder="each, case, license" onChange={(e) => set({ unit: e.target.value })} /></label></>}
      </div>
      {step === "ask" ? (
        <div>
          {onMe && <div className="mb-4 grid gap-4 sm:grid-cols-2"><label className="label">Your name<input className="field" maxLength={120} value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} /></label><label className="label">Your company<input className="field" maxLength={160} value={me.company} onChange={(e) => setMe({ ...me, company: e.target.value })} /></label></div>}
          <p className="text-sm font-semibold">Your request</p>
          <pre className="mt-1 max-h-72 overflow-y-auto rounded-lg border border-line bg-paper p-4 font-sans text-[15px] whitespace-pre-wrap">{request.body}</pre>
          <div className="mt-3"><Tick checked={named} onChange={setNamed}>Name the agency and solicitation. They could then quote your competitors on it too.</Tick></div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a className="btn" href={mailto(q.email, request)} onClick={() => set({ askedOn: asked() })}>Open in my email</a>
            <button type="button" className="btn btn-plain" onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${request.subject}\n\n${request.body}`);
                set({ askedOn: asked() });
                setCopied(true);
              } catch {
                setError("This browser blocked copying. Select the text above and copy it.");
              }
            }}>{copied ? "Copied" : "Copy the text"}</button>
          </div>
          <p className="mt-2 text-sm text-soft">You send it from your own email. FedPrice never contacts anyone, and your prices are never in the request.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">{sub ? "Their price" : "Price for each"}<NumberField kind="usd" label={sub ? "Their price" : "Price for each"} value={q.unitPrice} max={1e12} onChange={(v) => set({ unitPrice: v, ...(q.status === "asked" && v > 0 ? { status: "received" as const } : {}) })} /></label>
          <label className="label">Shipping and extras, in total<NumberField kind="usd" label="Shipping and extras, in total" value={q.extra} max={1e12} onChange={(extra) => set({ extra })} /></label>
          <Choice label="You pay this" value={q.every} onChange={(every) => set({ every })} options={[{ value: "once", name: "Once" }, { value: "year", name: "Every year" }]} />
          <p className="self-end text-[15px]">Costs you <strong className="num">{usd(landed(q), 2)}</strong>{q.every === "year" && " a year"}</p>
          <label className="label">Good until<input className="field" type="date" value={q.validUntil ?? ""} onChange={(e) => set({ validUntil: e.target.value || null })} /></label>
          {!sub && <><label className="label">Days to deliver<NumberField label="Days to deliver" blank="Not told yet" value={q.leadDays ?? 0} max={3650} onChange={(v) => set({ leadDays: v ? Math.round(v) : null })} /></label><label className="label">Made in (country)<input className="field" maxLength={60} value={q.origin} onChange={(e) => set({ origin: e.target.value })} /></label></>}
          <label className="label sm:col-span-2">Notes<input className="field" maxLength={2000} value={q.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
        </div>
      )}
      {error && <Problem>{error}</Problem>}
      <div className="flex flex-wrap justify-end gap-2">
        {step === "price" && landed(q) > 0 && q.status !== "chosen" && <button type="button" className="btn btn-plain" onClick={() => save({ status: "chosen" })}>Save and use this one</button>}
        <button type="button" className="btn btn-plain" onClick={onClose}>Cancel</button><button className="btn">Save</button>
      </div>
    </form>
  );
}
