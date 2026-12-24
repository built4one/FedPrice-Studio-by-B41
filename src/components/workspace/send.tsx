"use client";
import { useState } from "react";
import type { Check, StepId } from "@/lib/checks/run";
import { explainChange, type Change as PriceChange } from "@/lib/engine/diff";
import { newId } from "@/lib/engine/new-bid";
import type { Bid } from "@/lib/engine/types";
import { count, ruleUrl, shortDate, signedUsd, usd } from "@/lib/format";
import type { ActivityRow, VersionRow } from "@/lib/server/bids";
import { NEXT, STATUS_NAMES, type Status } from "@/lib/status";
import { Problem } from "../fields";
import { levelStyle } from "../level";
import type { BidStore } from "./store";

export interface History {
  versions: VersionRow[];
  activity: ActivityRow[];
}
/** Versions and approval. The demo keeps them in memory, a saved bid keeps them in the database. */
export interface Backend {
  history: History;
  saveVersion: (label: string) => Promise<void>;
  readVersion: (n: number) => Promise<Bid>;
  setStatus: ((to: Status) => Promise<void>) | null;
  owner: boolean;
}

export function Send({ store, locked, status, backend, go }: { store: BidStore; locked: boolean; status: Status; backend: Backend; go: (s: StepId, lines?: string[]) => void }) {
  return (
    <section aria-labelledby="send-h">
      <h2 id="send-h" className="text-2xl">Review and send</h2>
      <Checks checks={store.checks} go={go} />
      <Checklist store={store} locked={locked} />
      <Downloads store={store} />
      <Versions store={store} locked={locked} backend={backend} />
      {backend.setStatus && <Approval status={status} backend={backend} fixes={store.checks.filter((c) => c.level === "fix").length} />}
    </section>
  );
}

function Checks({ checks, go }: { checks: Check[]; go: (s: StepId, lines?: string[]) => void }) {
  const open = checks.filter((c) => c.level !== "pass");
  const good = checks.filter((c) => c.level === "pass");
  return (
    <>
      <p className="mt-1 max-w-2xl text-soft">What an experienced reviewer would ask before this price leaves the building.</p>
      <ul className="panel mt-5 divide-y divide-line">
        {open.map((c) => <CheckRow key={c.id} check={c} go={go} />)}
        {!open.length && <li className="flex items-center gap-2 px-4 py-4 font-semibold text-accent">{levelStyle.pass.icon} Nothing left to fix or look at</li>}
      </ul>
      {good.length > 0 && (
        <details className="mt-3">
          <summary className="text-[15px] font-semibold">{count(good.length, "check")} passed</summary>
          <ul className="panel mt-2 divide-y divide-line">{good.map((c) => <CheckRow key={c.id} check={c} go={go} />)}</ul>
        </details>
      )}
    </>
  );
}

function CheckRow({ check: c, go }: { check: Check; go: (s: StepId, lines?: string[]) => void }) {
  const url = c.rule && ruleUrl(c.rule);
  const s = levelStyle[c.level];
  return (
    <li className="flex gap-3 px-4 py-3">
      <span className={`mt-0.5 ${s.color}`}>{s.icon}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-x-3 gap-y-2 sm:flex-row">
      <div className="min-w-0 flex-1">
        <p className="font-semibold"><span className="sr-only">{s.name}: </span>{c.title}</p>
        <p className="text-[15px]">{c.detail}</p>
        {c.rule && <p className="text-sm text-soft">{url ? <a href={url} target="_blank" rel="noreferrer">{c.rule}</a> : c.rule}</p>}
      </div>
      {c.level !== "pass" && c.step !== "send" && <button type="button" className="btn btn-plain btn-small self-start" onClick={() => go(c.step, c.lines)}>Go there</button>}
      </div>
    </li>
  );
}

function Checklist({ store, locked }: { store: BidStore; locked: boolean }) {
  const { bid, change } = store;
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const set = (id: string, status: Bid["requirements"][number]["status"]) => change((b) => ({ ...b, requirements: b.requirements.map((q) => (q.id === id ? { ...q, status } : q)) }));
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-2">
      <div>
        <h3 className="text-lg">Pricing instructions</h3>
        <p className="text-[15px] text-soft">Tick each one when your submission does what it asks.</p>
        <ul className="panel mt-2 divide-y divide-line empty:hidden">
          {bid.requirements.map((q) => (
            <li key={q.id} className="flex gap-3 px-4 py-3 text-[15px]">
              <input id={q.id} type="checkbox" className="mt-0.5" disabled={locked} checked={q.status === "done"} onChange={(e) => set(q.id, e.target.checked ? "done" : "open")} />
              <div className="min-w-0 flex-1">
                <label htmlFor={q.id} className={q.status === "not_applicable" ? "text-soft line-through" : ""}>{q.text}</label>
                <p className="text-sm text-soft">{q.source ? `${q.source.doc}, page ${q.source.page}` : "Added by you"}</p>
              </div>
              {!locked && <button type="button" className="link-btn self-start text-sm" onClick={() => (q.source ? set(q.id, q.status === "not_applicable" ? "open" : "not_applicable") : change((b) => ({ ...b, requirements: b.requirements.filter((x) => x.id !== q.id) })))}>{q.source ? (q.status === "not_applicable" ? "Applies" : "Doesn't apply") : "Remove"}</button>}
            </li>
          ))}
        </ul>
        {!locked && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; change((b) => ({ ...b, requirements: [...b.requirements, { id: newId("q"), text: text.trim(), status: "open", source: null }] })); setText(""); }}><input className="field" aria-label="Instruction to add" placeholder="Add an instruction" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} /><button className="btn btn-plain" disabled={!text.trim()}>Add</button></form>}
      </div>
      <div>
        <h3 className="text-lg">Assumptions</h3>
        <p className="text-[15px] text-soft">What has to be true for this price to hold. They go in your price narrative.</p>
        <ul className="panel mt-2 divide-y divide-line empty:hidden">
          {bid.assumptions.map((a, i) => (
            <li key={i} className="flex gap-2 px-2 py-1">
              <textarea className="field field-quiet [field-sizing:content] !min-h-0 resize-none text-[15px]" rows={1} aria-label={`Assumption ${i + 1}`} disabled={locked} maxLength={600} value={a} onChange={(e) => change((b) => ({ ...b, assumptions: b.assumptions.map((x, k) => (k === i ? e.target.value : x)) }), `assume.${i}`)} />
              {!locked && <button type="button" className="link-btn text-sm" onClick={() => change((b) => ({ ...b, assumptions: b.assumptions.filter((_, k) => k !== i) }))}>Remove</button>}
            </li>
          ))}
        </ul>
        {!locked && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!note.trim()) return; change((b) => ({ ...b, assumptions: [...b.assumptions, note.trim()] })); setNote(""); }}><input className="field" aria-label="Assumption to add" placeholder="Add an assumption" maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} /><button className="btn btn-plain" disabled={!note.trim()}>Add</button></form>}
      </div>
    </div>
  );
}

const fileName = (bid: Bid, what: string, ext: string) => `${(bid.basics.solicitation || bid.basics.title || "Bid").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "Bid"}-${what}.${ext}`;
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Downloads({ store }: { store: BidStore }) {
  const { bid, checks, result } = store;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fixes = checks.filter((c) => c.level === "fix").length;
  const sub = bid.basics.role === "sub";
  const make = async (what: "full" | "prices" | "narrative" | "narrative-costs") => {
    setBusy(what);
    setError(null);
    try {
      if (what === "full" || what === "prices") {
        const { createWorkbook } = await import("@/lib/export/workbook");
        const data = await createWorkbook(bid, what, result).xlsx.writeBuffer();
        save(new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fileName(bid, what === "full" ? "cost-build-up" : "prices", "xlsx"));
      } else {
        const { narrativeBlob } = await import("@/lib/export/narrative");
        save(await narrativeBlob(bid, what === "narrative-costs"), fileName(bid, what === "narrative" ? "price-narrative" : "price-narrative-with-rates", "docx"));
      }
    } catch (e) {
      console.error(e);
      setError("The file could not be made. Try again.");
    } finally {
      setBusy(null);
    }
  };
  const files = [
    { id: "prices", name: "Prices only, Excel", text: `Price schedule, hours and billing rates. Your pay and indirect rates are not in this file${sub ? ". This is the one to send to a prime" : ", so it doesn't show what the work costs you"}.`, best: sub },
    { id: "full", name: "Full cost build-up, Excel", text: "Every step from pay to price with working formulas. For the contracting officer or your own files. Never send it to a prime or a competitor.", best: !sub },
    { id: "narrative", name: "Price narrative, Word", text: "The written part: summary, how you got the hours, assumptions, and where each instruction is met. No indirect rates.", best: false },
    { id: "narrative-costs", name: "Price narrative with your rates, Word", text: "The same, plus your indirect rates and profit. Only when the solicitation asks for them.", best: false },
  ] as const;
  return (
    <div className="mt-8">
      <h3 className="text-lg">Download</h3>
      {fixes > 0 && <p className="mt-1 text-[15px] text-bad">{count(fixes, "problem")} above still {fixes === 1 ? "needs" : "need"} fixing before you send this.</p>}
      {error && <div className="mt-2"><Problem>{error}</Problem></div>}
      <ul className="mt-2 grid gap-3 sm:grid-cols-2">
        {files.map((f) => (
          <li key={f.id} className="panel flex flex-col p-4">
            <p className="font-semibold">{f.name}</p>
            <p className="mt-1 flex-1 text-[15px] text-soft">{f.text}</p>
            <button type="button" className={`btn mt-3 self-start ${f.best ? "" : "btn-plain"}`} disabled={busy !== null || result.total.price <= 0} onClick={() => make(f.id)}>{busy === f.id ? "Making the file…" : "Download"}<span className="sr-only"> {f.name}</span></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Versions({ store, locked, backend }: { store: BidStore; locked: boolean; backend: Backend }) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<{ n: number; doc: Bid; changes: PriceChange[]; from: number } | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const { versions, activity } = backend.history;
  return (
    <div className="mt-8">
      <h3 className="text-lg">Versions</h3>
      <p className="max-w-2xl text-[15px] text-soft">Save a version before a big change or a review. Later you can see exactly what moved the price since then.</p>
      <form className="mt-2 flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { await backend.saveVersion(label.trim() || "Saved version"); setLabel(""); }); }}>
        <input className="field" aria-label="Version name" placeholder="Name it, such as Before final review" maxLength={160} value={label} onChange={(e) => setLabel(e.target.value)} />
        <button className="btn btn-plain" disabled={busy}>Save version</button>
      </form>
      {error && <div className="mt-2"><Problem>{error}</Problem></div>}
      {versions.length > 0 && (
        <ul className="panel mt-3 divide-y divide-line">
          {versions.map((v) => (
            <li key={v.n} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <p className="min-w-0 flex-1"><strong>{v.n}. {v.label}</strong><span className="block text-sm text-soft">{[v.by, shortDate(v.at)].filter(Boolean).join(", ")}</span></p>
                <p className="num">{usd(v.total)}</p>
                <button type="button" className="link-btn text-[15px]" aria-expanded={shown?.n === v.n} disabled={busy} onClick={() => (shown?.n === v.n ? setShown(null) : void run(async () => { const doc = await backend.readVersion(v.n); setShown({ n: v.n, doc, from: v.total, changes: explainChange(doc, store.bid) }); }))}>{shown?.n === v.n ? "Hide" : "What changed since?"}</button>
              </div>
              {shown?.n === v.n && (
                <div className="mt-2 rounded-lg bg-paper p-3">
                  {shown.changes.length === 0 ? <p className="text-[15px]">Nothing that affects the price.</p> : (
                    <table className="w-full text-[15px]">
                      <tbody>
                        <tr><td className="py-1">Version {v.n}</td><td className="num py-1 text-right">{usd(shown.from)}</td></tr>
                        {shown.changes.map((c, i) => <tr key={i}><td className="py-1"><strong>{c.label}</strong> <span className="text-soft">{c.detail}</span></td><td className="num py-1 text-right">{signedUsd(c.effect)}</td></tr>)}
                        <tr className="border-t border-ink/50 font-semibold"><td className="py-1">Price when you looked</td><td className="num py-1 text-right">{usd(shown.from + shown.changes.reduce((t, c) => t + c.effect, 0))}</td></tr>
                      </tbody>
                    </table>
                  )}
                  {!locked && <button type="button" className="link-btn mt-1 text-sm" onClick={() => store.change(() => shown.doc)}>Go back to this version</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {activity.length > 0 && (
        <details className="mt-3 text-[15px]">
          <summary className="font-semibold">Who did what</summary>
          <ul className="mt-1 grid gap-1">{activity.map((a, i) => <li key={i}>{a.what} <span className="text-soft">{[a.by, shortDate(a.at)].filter(Boolean).join(", ")}</span></li>)}</ul>
        </details>
      )}
    </div>
  );
}

const MOVE: Record<Status, string> = { draft: "Reopen for changes", approved: "Approve this price", submitted: "Mark as submitted", won: "We won", lost: "We lost" };

function Approval({ status, backend, fixes }: { status: Status; backend: Backend; fixes: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const move = async (to: Status) => {
    setBusy(true);
    setError(null);
    try {
      await backend.setStatus!(to);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const options = NEXT[status].filter((to) => backend.owner || (to !== "approved" && to !== "draft"));
  return (
    <div className="panel mt-8 p-4">
      <h3 className="text-lg">{status === "draft" ? "Approve" : `This bid is ${STATUS_NAMES[status].toLowerCase()}`}</h3>
      <p className="mt-1 text-[15px] text-soft">{status === "draft" ? (backend.owner ? "Approving locks the price and keeps a copy of exactly what you approved." : "A workspace owner approves the price when it is ready.") : "The price is locked. An owner can reopen it if something has to change."}</p>
      {status === "draft" && backend.owner && fixes > 0 && <p className="mt-2 text-[15px] text-bad">{count(fixes, "problem")} still {fixes === 1 ? "needs" : "need"} fixing.</p>}
      {error && <div className="mt-2"><Problem>{error}</Problem></div>}
      {options.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{options.map((to, i) => <button key={to} type="button" disabled={busy} className={`btn ${i > 0 || to === "draft" || (to === "approved" && fixes > 0) ? "btn-plain" : ""}`} onClick={() => move(to)}>{status === "won" || status === "lost" ? "Change the result" : MOVE[to]}</button>)}</div>}
    </div>
  );
}
