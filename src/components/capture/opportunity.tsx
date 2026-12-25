"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { changed, factsFrom, followOns, gone } from "@/lib/capture/changes";
import { QUESTIONS, verdict } from "@/lib/capture/decide";
import { setAsideRule } from "@/lib/capture/fit";
import { KINDS, takesOffers, type Notice } from "@/lib/capture/notices";
import { calendar, nextStep, planFrom, replan, stageOf, today } from "@/lib/capture/plan";
import { landed, newQuote, quoteWarnings } from "@/lib/capture/quotes";
import { setHolder } from "@/lib/capture/start";
import { ANSWERS, STAGE_NAMES, STAGES, type Answer, type Facts, type Opportunity, type QuoteRow, type SavedOpportunity } from "@/lib/capture/types";
import { newId } from "@/lib/engine/new-bid";
import { shortDate, usd } from "@/lib/format";
import { STATE_CODES } from "@/lib/reader/scan";
import { industry } from "@/lib/reference/naics";
import { STATUS_NAMES } from "@/lib/status";
import { awardUrl } from "@/lib/capture/awards";
import { Dialog, NumberField, Problem } from "../fields";
import { Close } from "../icons";
import { useAutosave } from "../workspace/store";
import { Due, LongText, PastAwards, Reasons } from "./bits";
import { useCapture, useNotices, type Capture, type CaptureData, type Me } from "./data";
import { Contacts, readDetail } from "./notice-view";
import { QuoteForm } from "./quote-form";

export function OpportunityPage({ data, id, me }: { data: CaptureData | null; id: string; me: Me | null }) {
  const capture = useCapture(data);
  const saved = capture.opportunities.find((o) => o.id === id);
  if (!capture.ready) return <p className="pulse py-16 text-center text-soft">Opening…</p>;
  if (!saved) return <div className="py-12"><h1 className="text-2xl">This opportunity isn&apos;t here</h1><p className="mt-2 text-soft">{capture.signedIn ? "Someone removed it." : "Without an account, your pipeline stays in the browser where you saved it."} <Link href="/pipeline">Go to your pipeline</Link></p></div>;
  return <Editor key={id} saved={saved} capture={capture} me={me} />;
}

type Set = (fn: (o: Opportunity) => Opportunity) => void;

function Editor({ saved, capture, me }: { saved: SavedOpportunity; capture: Capture; me: Me | null }) {
  const router = useRouter();
  const { id, bid } = saved;
  const [doc, setDoc] = useState(saved.doc);
  const { save } = capture;
  const persist = useCallback(async (o: Opportunity) => void (await save(id, o)), [save, id]);
  const { state, flush } = useAutosave(doc, persist, true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"facts" | "remove" | null>(null);
  const f = doc.facts;
  const stage = stageOf(doc, bid);
  const live = { ...saved, doc };
  const step = nextStep(live);
  const open = stage === "watching" || stage === "bidding";
  const { index } = useNotices(open && Boolean(f.noticeId || doc.holder));
  const update = useMemo(() => (index && open ? changed(index, f) : null), [index, open, f]);
  const missing = useMemo(() => Boolean(index && open && gone(index, f)), [index, open, f]);
  const next = useMemo(() => (index && open ? followOns(index, doc) : []), [index, open, doc]);

  const price = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!(await flush())) throw new Error("Your last change isn't saved yet. Try again in a moment.");
      router.push(await capture.price(id));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  /** Takes a newer notice, or the new solicitation for a tracked contract. */
  const take = async (n: Notice) => {
    setBusy(true);
    setError(null);
    try {
      const facts = factsFrom(await readDetail(n));
      const first = !doc.facts.noticeId;
      setDoc((o) => ({ ...o, source: "sam", facts, tasks: first && takesOffers(facts.kind) ? [...o.tasks.filter((t) => t.done), ...planFrom(facts.due)] : replan(o.tasks, facts.due) }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // Before the solicitation is out, all anyone can do is a rough estimate.
  const early = doc.source === "award" || (f.kind !== null && !takesOffers(f.kind));
  const priceButton = <button type="button" className={`btn w-full ${early && !bid ? "btn-plain" : ""}`} disabled={busy} onClick={price}>{bid ? "Open the price" : early ? "Start a rough estimate" : "Start the price"}</button>;
  return (
    <>
      <p className="flex flex-wrap items-center justify-between gap-x-4 text-[15px]"><Link href="/pipeline">Pipeline</Link><span role="status" className={`text-sm ${state.kind === "failed" ? "font-semibold text-bad" : "text-soft"}`}>{state.kind === "saved" ? "Saved" : state.kind === "failed" ? "Not saved" : "Saving…"}</span></p>
      <h1 className="mt-1 text-2xl sm:text-3xl">{f.title}</h1>
      <p className="mt-1 text-soft">{[f.office, f.agency].filter((x, i, a) => x && a.indexOf(x) === i).join(", ") || "No agency given"}{f.number && `. ${f.number}`}</p>
      <div className="mt-4 grid gap-3 empty:hidden">
        {state.kind === "failed" && <Problem>{state.message} {state.final && <button type="button" className="link-btn !text-bad" onClick={() => location.reload()}>Reload</button>}</Problem>}
        {error && <Problem>{error}</Problem>}
        {update && (
          <section className={`rounded-xl p-4 ${update.changes.some((c) => c.big) ? "bg-warn-wash" : "bg-wash"}`} aria-label="Changed on SAM.gov">
            <h2 className="text-base">SAM.gov posted a new version on {shortDate(update.notice.posted.slice(0, 10))}</h2>
            <ul className="mt-1 text-[15px]">{update.changes.map((c) => <li key={c.what}>{c.what}: <span className="line-through decoration-1">{c.from}</span> is now <strong>{c.to}</strong></li>)}</ul>
            <p className="mt-1 text-[15px]">Amendments often change the files too, so open the SAM.gov page before you go on.</p>
            <button type="button" className="btn btn-small mt-3" disabled={busy} onClick={() => take(update.notice)}>Use the new version{doc.tasks.some((t) => !t.done) && update.changes.some((c) => c.what === "Due") ? " and move my plan" : ""}</button>
          </section>
        )}
        {missing && <p className="rounded-xl bg-warn-wash p-4 text-[15px]">SAM.gov no longer lists this notice, and it wasn&apos;t due yet. It may be cancelled. {f.link && <a href={f.link} target="_blank" rel="noreferrer">Check its page</a>} before you do more work.</p>}
        {next.length > 0 && (
          <section className="rounded-xl bg-wash p-4">
            <h2 className="text-base">This may be the new solicitation</h2>
            <ul className="mt-2 grid gap-2 text-[15px]">{next.map((n) => <li key={n.id} className="flex flex-wrap items-center gap-x-4 gap-y-1"><span className="min-w-60 flex-1"><Link href={`/find?stage=all&n=${n.id}`}>{n.title}</Link><span className="block text-sm text-soft">{KINDS[n.kind].name}. <Due due={n.due} kind={n.kind} /></span></span><button type="button" className="btn btn-plain btn-small" disabled={busy} onClick={() => take(n)}>Yes, use it</button></li>)}</ul>
          </section>
        )}
      </div>

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_290px]">
        <aside className="grid gap-4 lg:sticky lg:top-4 lg:order-last">
          {step.where !== "none" && (
            <div className={`rounded-xl p-4 ${step.urgent ? "bg-warn-wash" : "bg-wash"}`}>
              <p className="text-sm font-semibold text-soft">Do this next</p>
              <p className="mt-0.5 text-lg leading-snug font-semibold">{step.text}</p>
              {step.where === "price" ? stage !== "submitted" && <div className="mt-3">{priceButton}</div> : <a className="mt-2 inline-block text-[15px] font-semibold" href={`#${step.where}`}>Go to it</a>}
            </div>
          )}
          <div className="panel p-4 text-[15px]">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-1">
              <div><dt className="text-sm text-soft">{f.kind && !takesOffers(f.kind) ? "Answer by" : "Offers due"}</dt><dd>{f.due ? <Due due={f.due} kind={f.kind} full /> : doc.holder ? `Not out yet. The current contract ends ${shortDate(doc.holder.end)}` : "Not set"}</dd></div>
              <div><dt className="text-sm text-soft">Who can bid</dt><dd>{doc.source === "award" ? "Not known yet" : setAsideRule(f.setAside, f.setAsideName).name}</dd></div>
              <div><dt className="text-sm text-soft">Industry</dt><dd>{f.naics ? `${f.naics} ${industry(f.naics)?.name ?? ""}` : "Not stated"}</dd></div>
              <div><dt className="text-sm text-soft">Where</dt><dd>{[f.city, f.state].filter(Boolean).join(", ") || "Not stated"}</dd></div>
              <div className="col-span-2 lg:col-span-1"><dt className="text-sm text-soft">Your price</dt><dd className="num">{bid ? <strong>{usd(bid.total)}</strong> : "Not started"}{bid && capture.signedIn && `, ${STATUS_NAMES[bid.status].toLowerCase()}`}</dd></div>
            </dl>
            <label className="label mt-4">Stage
              {stage !== doc.stage ? <span className="text-[15px]">{STAGE_NAMES[stage]}, from the bid</span> : <select className="field field-small" value={doc.stage} onChange={(e) => setDoc((o) => ({ ...o, stage: e.target.value as Opportunity["stage"] }))}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_NAMES[s]}</option>)}</select>}
            </label>
            {step.where !== "price" && open && <div className="mt-4">{priceButton}</div>}
            <p className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">{f.link && <a href={f.link} target="_blank" rel="noreferrer">SAM.gov page and files</a>}<button type="button" className="link-btn" onClick={() => setDialog("facts")}>Edit details</button><button type="button" className="link-btn !text-bad" onClick={() => setDialog("remove")}>Remove</button></p>
          </div>
        </aside>

        <div className="grid min-w-0 gap-10">
          <Decide doc={doc} kept={saved.doc.decision} set={setDoc} capture={capture} open={stage === "watching" || stage === "bidding" || stage === "passed"} />
          <Plan doc={doc} set={setDoc} />
          <Quotes doc={doc} set={setDoc} capture={capture} me={me} hasBid={bid !== null} />
          <section id="holder" className="scroll-mt-4">
            <h2 className="text-xl">Who does it now</h2>
            {doc.holder && (
              <div className="panel mt-3 p-4 text-[15px]">
                <p className="flex flex-wrap items-baseline justify-between gap-x-4"><strong>{doc.holder.company}</strong><span className="num">{usd(doc.holder.amount)} awarded so far</span></p>
                <p className="text-soft">Contract {doc.holder.number}{doc.holder.start && `, ${shortDate(doc.holder.start)}`}{doc.holder.end && ` to ${shortDate(doc.holder.end)}`}</p>
                <p className="mt-1 flex items-baseline gap-4"><a href={awardUrl(doc.holder.awardId)} target="_blank" rel="noreferrer">Record on USAspending.gov</a><button type="button" className="link-btn" onClick={() => setDoc((o) => ({ ...o, holder: null }))}>Not this one</button></p>
              </div>
            )}
            <div className="mt-3"><PastAwards ask={{ title: f.title, naics: f.naics, agency: f.agency, office: f.office, state: f.state }} picked={doc.holder?.awardId} onPick={(a) => setDoc((o) => setHolder(o, a))} /></div>
          </section>
          {(f.description || f.contacts.length > 0) && (
            <section id="facts" className="scroll-mt-4">
              <h2 className="text-xl">{doc.source === "award" ? "The current contract" : "What they say"}</h2>
              {f.description && <div className="mt-2"><LongText text={f.description} /></div>}
              {f.contacts.length > 0 && <div className="mt-4"><h3 className="mb-1 text-base">Who to ask</h3><Contacts list={f.contacts} subject={f.number || f.title} /></div>}
            </section>
          )}
          <section>
            <h2 className="text-xl"><label htmlFor="notes">Notes</label></h2>
            <textarea id="notes" className="field mt-2" rows={4} maxLength={20_000} value={doc.notes} onChange={(e) => setDoc((o) => ({ ...o, notes: e.target.value }))} placeholder="Calls, meetings, what the office cares about" />
          </section>
          {saved.doc.log.length > 0 && (
            <section>
              <h2 className="text-xl">History</h2>
              <ul className="mt-2 grid gap-1 text-[15px]">{saved.doc.log.slice(0, 30).map((l, i) => <li key={`${l.at}${i}`}>{l.what} <span className="text-soft">{l.by && `${l.by}, `}{shortDate(l.at)}</span></li>)}</ul>
            </section>
          )}
        </div>
      </div>
      <FactsForm open={dialog === "facts"} doc={doc} onClose={() => setDialog(null)} onSave={(facts, worth) => { setDoc((o) => ({ ...o, facts, worth, tasks: facts.due !== o.facts.due && facts.due ? replan(o.tasks, facts.due) : o.tasks })); setDialog(null); }} />
      <Dialog open={dialog === "remove"} onClose={() => setDialog(null)} title="Remove this opportunity?">
        <p className="mt-2">Its notes, plan and quotes go with it{bid ? (capture.signedIn ? ". The bid you priced stays in Bids" : ", and so does the price") : ""}. To keep a record, set the stage to Passed on instead.</p>
        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={() => setDialog(null)}>Keep</button><button type="button" className="btn !bg-bad" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            await flush();
            await capture.remove(id);
            router.push("/pipeline");
          } catch (e) {
            setError((e as Error).message);
            setDialog(null);
            setBusy(false);
          }
        }}>Remove</button></div>
      </Dialog>
    </>
  );
}

const SAY: Record<Answer, string> = { yes: "Yes", partly: "Partly", no: "No" };
function Decide({ doc, kept, set, capture, open }: { doc: Opportunity; /** As saved, with the name of the person who decided. */ kept: Opportunity["decision"]; set: Set; capture: Capture; open: boolean }) {
  const v = verdict(doc, capture.profile);
  const [why, setWhy] = useState(doc.decision?.why ?? "");
  const decide = (go: boolean) => set((o) => ({ ...o, stage: go ? "bidding" : "passed", decision: { go, why: why.trim(), by: "", at: new Date().toISOString() }, tasks: go && !o.tasks.some((t) => !t.done) ? [...o.tasks, ...planFrom(o.facts.due)] : o.tasks }));
  const tone = { blocked: "bg-bad-wash", go: "bg-wash", close: "bg-warn-wash", pass: "bg-warn-wash", early: "bg-paper border border-line" }[v.lean];
  const d = doc.decision && kept?.go === doc.decision.go ? kept : doc.decision;
  return (
    <section id="decide" className="scroll-mt-4">
      <h2 className="text-xl">Should you bid?</h2>
      <div className="mt-3"><Reasons list={v.facts} /></div>
      {d && <p className="mt-4 text-[15px]"><strong>{d.go ? "You decided to bid" : "You decided to pass"}</strong>{d.at && ` on ${shortDate(d.at)}`}{d.by && ` (${d.by})`}{d.why && `: ${d.why.replace(/[.\s]+$/, "")}`}. {open && <button type="button" className="link-btn" onClick={() => set((o) => ({ ...o, decision: null, stage: "watching" }))}>Decide again</button>}</p>}
      <details open={!d} key={d ? "decided" : "open"} className="mt-4">
      <summary className={d ? "text-[15px] font-semibold text-accent" : "hidden"}>Your answers</summary>
      <ul className="panel mt-3 divide-y divide-line">
        {QUESTIONS.map((q) => (
          <li key={q.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-60 flex-1"><p id={`q-${q.id}`} className="text-[15px] font-semibold">{q.text}</p><p className="text-sm text-soft">{q.hint}</p></div>
            <div role="group" aria-labelledby={`q-${q.id}`} className="flex rounded-lg border border-[#8d978e] bg-white p-0.5">
              {ANSWERS.map((a) => <button key={a} type="button" aria-pressed={doc.answers[q.id] === a} className={`min-h-8 rounded-md px-3 text-[15px] ${doc.answers[q.id] === a ? "bg-accent font-semibold text-white" : "hover:bg-wash"}`} onClick={() => set((o) => { const { [q.id]: old, ...rest } = o.answers; return { ...o, answers: old === a ? rest : { ...rest, [q.id]: a } }; })}>{SAY[a]}</button>)}
            </div>
          </li>
        ))}
      </ul>
      <div className={`mt-4 rounded-xl p-4 ${tone}`} role="status">
        <p className="font-semibold">{v.title}</p>
        <p className="text-[15px]">{v.detail}</p>
      </div>
      </details>
      {!d && open && (
        <div className="mt-4 grid gap-3">
          <label className="label">Why? A line for whoever asks later<input className="field" maxLength={1000} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
          <div className="flex gap-2"><button type="button" className="btn" onClick={() => decide(true)}>Bid on it</button><button type="button" className="btn btn-plain" onClick={() => decide(false)}>Pass</button></div>
        </div>
      )}
    </section>
  );
}

function Plan({ doc, set }: { doc: Opportunity; set: Set }) {
  const [title, setTitle] = useState("");
  const list = [...doc.tasks].sort((a, b) => Number(a.done) - Number(b.done) || ((a.due ?? "9") < (b.due ?? "9") ? -1 : 1));
  const patch = (id: string, over: Partial<Opportunity["tasks"][number]>) => set((o) => ({ ...o, tasks: o.tasks.map((t) => (t.id === id ? { ...t, ...over } : t)) }));
  const now = today();
  const download = () => {
    const url = URL.createObjectURL(new Blob([calendar(doc)], { type: "text/calendar" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${(doc.facts.number || doc.facts.title).replace(/[^A-Za-z0-9-]+/g, "-").slice(0, 50)}.ics` });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section id="plan" className="scroll-mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl">Plan</h2>{doc.tasks.some((t) => !t.done && t.due) && <button type="button" className="link-btn text-[15px]" onClick={download}>Add to my calendar</button>}</div>
      {list.length === 0 ? <p className="mt-2 text-[15px] text-soft">{doc.facts.due ? <><button type="button" className="link-btn" onClick={() => set((o) => ({ ...o, tasks: planFrom(o.facts.due) }))}>Make a plan</button> that works back from the due date, or add steps of your own.</> : "Add the steps you need."}</p> : (
        <ul className="panel mt-3 divide-y divide-line">
          {list.map((t) => (
            <li key={t.id} className="flex items-center gap-2 py-1.5 pr-1 pl-4">
              <input type="checkbox" checked={t.done} aria-label={`Done: ${t.title}`} onChange={(e) => patch(t.id, { done: e.target.checked })} />
              <div className="flex min-w-0 flex-1 flex-wrap items-center sm:flex-nowrap">
                <textarea rows={1} aria-label="Step" className={`field field-small field-quiet !min-h-0 min-w-0 flex-auto resize-none !py-1.5 [field-sizing:content] ${t.done ? "text-soft line-through" : ""}`} maxLength={200} value={t.title} onChange={(e) => patch(t.id, { title: e.target.value.replace(/\n/g, " ") })} />
                <input type="date" aria-label={`Date for ${t.title}`} className={`field field-small field-quiet !w-36 flex-none ${!t.done && t.due && t.due < now ? "font-semibold !text-bad" : !t.done && t.due === now ? "font-semibold !text-warn" : ""}`} value={t.due ?? ""} onChange={(e) => patch(t.id, { due: e.target.value || null })} />
              </div>
              <button type="button" className="p-2 text-soft hover:text-ink" aria-label={`Remove ${t.title}`} onClick={() => set((o) => ({ ...o, tasks: o.tasks.filter((x) => x.id !== t.id) }))}><Close /></button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim()) set((o) => ({ ...o, tasks: [...o.tasks, { id: newId("t"), title: title.trim(), due: null, done: false }] })); setTitle(""); }}>
        <input className="field field-small" aria-label="Add a step" placeholder="Add a step" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /><button className="btn btn-plain btn-small !min-h-9">Add</button>
      </form>
    </section>
  );
}

const QUOTE_STATE: Record<QuoteRow["status"], string> = { asked: "Waiting", received: "Got a price", chosen: "Using this one", declined: "Not using" };
function Quotes({ doc, set, capture, me, hasBid }: { doc: Opportunity; set: Set; capture: Capture; me: Me | null; hasBid: boolean }) {
  const [edit, setEdit] = useState<QuoteRow | null>(null);
  const put = (q: QuoteRow) => set((o) => ({ ...o, quotes: o.quotes.some((x) => x.id === q.id) ? o.quotes.map((x) => (x.id === q.id ? q : x)) : [...o.quotes, q] }));
  return (
    <section id="quotes" className="scroll-mt-4">
      <h2 className="text-xl">Quotes</h2>
      <p className="mt-1 text-[15px] text-soft">Prices from suppliers and subcontractors. The ones you use go into the bid as costs, with where they came from.</p>
      {doc.quotes.length > 0 && (
        <ul className="panel mt-3 divide-y divide-line">
          {doc.quotes.map((q) => {
            const warn = quoteWarnings(q, doc);
            const late = q.status === "asked" && q.dueBack && q.dueBack < today();
            return (
              <li key={q.id} className="px-4 py-3 text-[15px]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4"><strong>{q.company || "Supplier not picked"}</strong><span className="num font-semibold">{landed(q) > 0 ? `${usd(landed(q), 2)}${q.every === "year" ? " a year" : ""}` : ""}</span></div>
                <p className="line-clamp-2">{q.what || "Nothing described yet"}</p>
                <p className="text-sm"><span className={q.status === "chosen" ? "font-semibold text-accent" : late ? "font-semibold text-bad" : "text-soft"}>{q.status === "asked" && !q.askedOn ? "Not sent yet" : QUOTE_STATE[q.status]}{q.status === "asked" && q.dueBack && `, due back ${shortDate(q.dueBack)}`}</span></p>
                {warn.length > 0 && <p className="text-sm text-warn">{warn.join(". ")}.</p>}
                <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
                  <button type="button" className="link-btn" onClick={() => setEdit(q)}>Open</button>
                  {q.status !== "chosen" && landed(q) > 0 && <button type="button" className="link-btn" onClick={() => put({ ...q, status: "chosen" })}>Use this one</button>}
                  {q.status === "chosen" && <button type="button" className="link-btn" onClick={() => put({ ...q, status: "received" })}>Stop using it</button>}
                  <button type="button" className="link-btn !text-bad" onClick={() => set((o) => ({ ...o, quotes: o.quotes.filter((x) => x.id !== q.id) }))}>Remove<span className="sr-only"> the quote from {q.company}</span></button>
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {hasBid && doc.quotes.some((q) => q.status === "chosen") && <p className="mt-2 text-sm text-soft">If you pick a quote after starting the price, the Other costs step offers to add it.</p>}
      <button type="button" className="btn btn-plain mt-3" onClick={() => setEdit(newQuote(doc))}>Add a quote</button>
      <QuoteForm start={edit} opportunity={doc} partners={capture.partners} me={me ?? { name: capture.profile.person, company: capture.profile.company }} onMe={me ? null : ({ name, company }) => capture.saveProfile({ ...capture.profile, person: name.trim(), company: company.trim() })} onClose={() => setEdit(null)} onSave={put} onAddPartner={capture.addPartner} />
    </section>
  );
}

const ASIDES = ["", "NONE", "SBA", "8A", "HZC", "SDVOSBC", "WOSB", "EDWOSB"];
function FactsForm({ open, doc, onClose, onSave }: { open: boolean; doc: Opportunity; onClose: () => void; onSave: (f: Facts, worth: number | null) => void }) {
  return <Dialog open={open} onClose={onClose} title="Details">{open && <FactsFields doc={doc} onClose={onClose} onSave={onSave} />}</Dialog>;
}
function FactsFields({ doc, onClose, onSave }: { doc: Opportunity; onClose: () => void; onSave: (f: Facts, worth: number | null) => void }) {
  const [f, setF] = useState(doc.facts);
  const [worth, setWorth] = useState(doc.worth);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const set = (patch: Partial<Facts>) => setF((x) => ({ ...x, ...patch }));
  return (
    <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSave({ ...f, title: f.title.trim() || doc.facts.title }, worth); }}>
      <label className="label sm:col-span-2">Title<input ref={first} className="field" maxLength={400} value={f.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="label">Solicitation number<input className="field" maxLength={80} value={f.number} onChange={(e) => set({ number: e.target.value })} /></label>
      <label className="label">Agency<input className="field" maxLength={200} value={f.agency} onChange={(e) => set({ agency: e.target.value })} /></label>
      <label className="label">Due<input className="field" type="date" value={f.due.slice(0, 10)} onChange={(e) => set({ due: e.target.value })} /></label>
      <label className="label">Who can bid<select className="field" value={f.setAside} onChange={(e) => set({ setAside: e.target.value, setAsideName: "" })}>{[...new Set([...ASIDES, f.setAside])].map((c) => <option key={c} value={c}>{setAsideRule(c, f.setAsideName).name}</option>)}</select></label>
      <label className="label">Industry code<input className="field" inputMode="numeric" maxLength={6} value={f.naics} onChange={(e) => set({ naics: e.target.value.replace(/\D/g, "") })} /></label>
      <label className="label">State<select className="field" value={f.state} onChange={(e) => set({ state: e.target.value })}><option value="">Not stated</option>{STATE_CODES.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label className="label sm:col-span-2">What you think it&apos;s worth<NumberField kind="usd" digits={0} label="What you think it's worth" blank="Leave blank if you don't know" value={worth ?? 0} max={1e12} onChange={(v) => setWorth(v || null)} /></label>
      <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn btn-plain" onClick={onClose}>Cancel</button><button className="btn">Save</button></div>
    </form>
  );
}
