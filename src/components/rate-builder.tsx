"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { IndirectRates } from "@/lib/engine/types";
import { count, pct, ruleUrl, usd } from "@/lib/format";
import { BUCKETS, buildRates, PLACEHOLDER_RATES, QUESTIONS, readBooks, splitRow, type Account, type Bucket } from "@/lib/rates/books";
import type { RateSet, SavedRateSet } from "@/lib/rates/types";
import { Choice, NumberField, Problem, Tick } from "./fields";
import { api } from "./workspace/store";

type Method = RateSet["method"];
const CHOICES = (Object.keys(BUCKETS) as Bucket[]).map((b) => ({ value: b, name: BUCKETS[b].name }));
const EXAMPLE = `Services Revenue,1850000
Direct Labor,800000
Subcontractors,120000
Officer Compensation,110000
Bench Time Wages,40000
Payroll Taxes,80750
Health Insurance,96000
401(k) Match,28500
Paid Time Off,84750
Laptops and Software,18000
Office Rent,36000
Accounting and Legal,24000
Entertainment and Alcohol,2400
Interest Expense,6100`;
const STORE = "fedprice-demo-rates";

/** Turns a company's books, or a few plain answers, into fringe, overhead and G&A rates. */
export function RateBuilder({ saved, demo }: { saved: SavedRateSet | null; demo: boolean }) {
  const router = useRouter();
  const d = saved?.data;
  const [method, setMethod] = useState<Method | null>(d?.method ?? null);
  const [accounts, setAccounts] = useState<Account[]>(d?.accounts ?? []);
  const [typed, setTyped] = useState<IndirectRates>(d?.rates ?? { ...PLACEHOLDER_RATES, origin: "estimate", fringe: 0, overheadCompany: 0, overheadGovernment: 0, ga: 0 });
  const [gaBase, setGaBase] = useState(d?.rates.gaBase ?? "total_cost");
  const [governmentOverride, setGovernment] = useState<number | null>(d && d.rates.overheadGovernment !== d.rates.overheadCompany ? d.rates.overheadGovernment : null);
  const [handling, setHandling] = useState(d?.rates.handling ?? 0);
  const [approved, setApproved] = useState(d?.rates.origin === "approved");
  const [name, setName] = useState(saved?.name ?? `${new Date().getFullYear()} rates`);
  const [rev, setRev] = useState(saved?.rev ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const build = useMemo(() => buildRates(accounts, gaBase), [accounts, gaBase]);
  const worked = method === "books" || method === "questions";
  const rates: IndirectRates = {
    setId: saved?.id ?? null, name: name.trim() || "My rates", origin: approved ? "approved" : "estimate", gaBase, handling, coveredPayroll: d?.rates.coveredPayroll ?? PLACEHOLDER_RATES.coveredPayroll,
    ...(worked ? { fringe: build.rates.fringe, overheadCompany: build.rates.overheadCompany, overheadGovernment: governmentOverride ?? build.rates.overheadCompany, ga: build.rates.ga } : { fringe: typed.fringe, overheadCompany: typed.overheadCompany, overheadGovernment: typed.overheadGovernment, ga: typed.ga }),
  };
  const ready = worked ? accounts.some((a) => a.bucket === "direct_labor" && a.amount > 0) : typed.fringe + typed.overheadCompany + typed.ga > 0;

  const start = (m: Method) => {
    setError(null);
    setMethod(m);
    if (m === "questions" && !accounts.length) setAccounts(QUESTIONS.map((q) => ({ id: q.id, name: q.name, amount: 0, bucket: q.bucket, why: q.hint, rule: null })));
    if (m === "books" && accounts.every((a) => a.amount === 0)) setAccounts([]);
  };
  const load = (rows: string[][]) => {
    const read = readBooks(rows);
    if (!read.length) return setError("No accounts with amounts were found. The file needs a column of names and a column of yearly amounts.");
    setError(null);
    setAccounts(read);
  };
  const file = async (f: File | undefined) => {
    if (!f) return;
    try {
      const { readRows } = await import("@/lib/documents/extract");
      load(await readRows({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }));
    } catch {
      setError("That file could not be opened. Export the report as Excel (.xlsx) or CSV.");
    }
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    const data: RateSet = { method: method!, accounts: worked ? accounts : [], rates, notes: d?.notes ?? "" };
    try {
      if (demo) {
        // The demo bid picks these up from this browser.
        localStorage.setItem(STORE, JSON.stringify(rates));
        router.push("/demo#rates");
        return;
      }
      if (saved) {
        setRev((await api<{ rev: number }>(`/api/rates/${saved.id}`, "PUT", { name: rates.name, rev, data })).rev);
        setDone(true);
      } else {
        const { id } = await api<{ id: string }>("/api/rates", "POST", { name: rates.name, data });
        router.push(`/rates/${id}?saved=1`);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!method)
    return (
      <ul className="mt-6 grid gap-4 md:grid-cols-3">
        {([
          ["books", "I have a profit and loss report", "Export it from QuickBooks or any accounting software. FedPrice sorts each account and leaves out what the Government won't pay for.", "Use my report"],
          ["questions", "I'll answer a few questions", `${QUESTIONS.length} questions about a year of costs. Good for a new company working from a budget.`, "Answer questions"],
          ["typed", "I already know my rates", "Type them in, from your accountant or your last Government-approved rates.", "Type them in"],
        ] as const).map(([m, title, text, button]) => (
          <li key={m} className="panel flex flex-col p-5">
            <h2 className="text-lg">{title}</h2>
            <p className="mt-1 flex-1 text-[15px] text-soft">{text}</p>
            <button type="button" className={`btn mt-4 self-start ${m === "books" ? "" : "btn-plain"}`} onClick={() => start(m)}>{button}</button>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 gap-5">
        {method === "books" && !accounts.length && <Import onRows={load} onFile={file} />}
        {method === "books" && accounts.length > 0 && <Accounts accounts={accounts} set={setAccounts} restart={() => setAccounts([])} />}
        {method === "questions" && (
          <div className="panel divide-y divide-line">
            {QUESTIONS.map((q) => {
              const a = accounts.find((x) => x.id === q.id);
              return (
                <div key={q.id} className="grid items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_170px]">
                  <div><p className="font-semibold">{q.ask}</p><p className="text-sm text-soft">{q.hint}</p></div>
                  <NumberField kind="usd" digits={0} label={q.ask} value={a?.amount ?? 0} onChange={(amount) => setAccounts((all) => all.map((x) => (x.id === q.id ? { ...x, amount } : x)))} />
                </div>
              );
            })}
          </div>
        )}
        {method === "typed" && (
          <div className="panel divide-y divide-line">
            {([["fringe", "Fringe", "Payroll taxes, benefits and paid leave, as a share of pay"], ["overheadCompany", "Overhead, your site", "Supporting contract staff, as a share of pay and fringe"], ["overheadGovernment", "Overhead, Government site", "Use the same number if you keep one rate"], ["ga", "G&A", "Running the company, as a share of cost"]] as const).map(([k, n, help]) => (
              <div key={k} className="grid items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_130px]">
                <div><p className="font-semibold">{n}</p><p className="text-sm text-soft">{help}</p></div>
                <NumberField kind="percent" max={500} label={n} value={typed[k]} onChange={(v) => setTyped((t) => ({ ...t, [k]: v, ...(k === "overheadCompany" && t.overheadGovernment === t.overheadCompany ? { overheadGovernment: v } : {}) }))} />
              </div>
            ))}
          </div>
        )}
        <button type="button" className="link-btn justify-self-start text-[15px]" onClick={() => setMethod(null)}>Use a different way</button>
      </div>

      <div className="grid gap-4 lg:sticky lg:top-4">
        <div className="panel p-4">
          <h2 className="text-lg">Your rates</h2>
          {!ready ? <p className="mt-1 text-[15px] text-soft">{worked ? "They appear here once there is billable pay to measure against." : "Type at least one rate."}</p> : (
            <>
              {worked ? (
                <div className="mt-3 grid gap-4">
                  {build.steps.map((s) => (
                    <div key={s.name}>
                      <p className="flex items-baseline justify-between"><strong>{s.name}</strong><span className="num text-2xl font-bold">{pct(s.rate)}</span></p>
                      <p className="num text-sm text-soft">{usd(s.pool)} ÷ {usd(s.base)}</p>
                      <p className="text-sm text-soft">{s.poolLabel}, divided by {s.baseLabel[0].toLowerCase() + s.baseLabel.slice(1)}</p>
                    </div>
                  ))}
                  {build.unallowable > 0 && <p className="border-t border-line pt-3 text-sm">{usd(build.unallowable)} was left out because the Government won&apos;t pay for it.</p>}
                </div>
              ) : null}
              <p className="mt-3 border-t border-line pt-3 text-[15px]">$50.00 of pay costs you <strong className="num">{usd(50 * (1 + rates.fringe) * (1 + rates.overheadCompany) * (1 + rates.ga), 2)}</strong> before any profit.</p>
            </>
          )}
          {worked && ready && build.problems.length > 0 && <ul className="mt-3 grid gap-2 rounded-lg bg-warn-wash p-3 text-sm">{build.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          {worked && build.unsorted > 0 && <p className="mt-3 rounded-lg bg-warn-wash p-3 text-sm">{usd(build.unsorted)} still needs a choice, so it isn&apos;t in these rates yet.</p>}
        </div>
        <details className="panel" open={governmentOverride !== null || handling > 0 || undefined}>
          <summary className="px-4 py-3 font-semibold">Fine-tune</summary>
          <div className="grid gap-4 border-t border-line p-4">
            {worked && (
              <div className="grid gap-2">
                <Tick checked={governmentOverride !== null} onChange={(v) => setGovernment(v ? build.rates.overheadCompany : null)}>Use a separate, lower overhead rate at Government sites</Tick>
                {governmentOverride !== null && <NumberField kind="percent" max={500} label="Overhead at Government sites" value={governmentOverride} onChange={setGovernment} />}
              </div>
            )}
            <Choice label="What G&A is charged on" value={gaBase} onChange={setGaBase} options={[{ value: "total_cost", name: "Every cost" }, { value: "value_added", name: "All but materials and subs" }]} />
            <label className="label">Material and subcontract handling<NumberField kind="percent" max={500} label="Handling rate" value={handling} onChange={setHandling} /></label>
            <Tick checked={approved} onChange={setApproved}>The Government has approved these rates</Tick>
          </div>
        </details>
        <div className="panel grid gap-3 p-4">
          <label className="label">Name<input className="field" maxLength={160} value={name} onChange={(e) => { setName(e.target.value); setDone(false); }} /></label>
          {error && <Problem>{error}</Problem>}
          {done && <p role="status" className="text-[15px] font-semibold text-accent">Saved. Bids already started keep their old rates until you update them.</p>}
          <button type="button" className="btn" disabled={!ready || busy} onClick={save}>{busy ? "Saving…" : demo ? "Use these in the sample bid" : "Save rates"}</button>
          {demo && <p className="text-sm text-soft">Your numbers stay in this browser. <Link href="/sign-up">Create an account</Link> to keep them for every bid.</p>}
        </div>
        <p className="text-sm text-soft">This is the usual three-rate method for a services company. If the Government audits your costs, have your accountant check that it matches how your books are kept.</p>
      </div>
    </div>
  );
}

function Import({ onRows, onFile }: { onRows: (rows: string[][]) => void; onFile: (f: File | undefined) => void }) {
  const [text, setText] = useState("");
  const rows = (t: string) => t.split(/\r?\n/).filter((l) => l.trim()).map((l) => splitRow(l, l.includes("\t") ? "\t" : ","));
  return (
    <div className="panel p-5">
      <h2 className="text-lg">Add a year of costs</h2>
      <p className="mt-1 max-w-2xl text-[15px] text-soft">Use the last full year, or a budget for the year you will do the work. In QuickBooks, open Profit and Loss, set the dates to a full year, and export to Excel. The file is read on your computer.</p>
      <label className="btn mt-4 cursor-pointer has-focus-visible:outline-2">Choose the report<input type="file" accept=".xlsx,.csv,.txt" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} /></label>
      <label className="label mt-5">Or paste the account names and amounts<textarea className="field min-h-32 font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Direct Labor\t800,000\nPayroll Taxes\t80,750"} /></label>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <button type="button" className="btn btn-plain" disabled={!text.trim()} onClick={() => onRows(rows(text))}>Sort these accounts</button>
        <button type="button" className="link-btn text-[15px]" onClick={() => onRows(rows(EXAMPLE))}>Try it with example books</button>
      </div>
    </div>
  );
}

function Accounts({ accounts, set, restart }: { accounts: Account[]; set: (fn: (a: Account[]) => Account[]) => void; restart: () => void }) {
  const patch = (id: string, part: Partial<Account>) => set((all) => all.map((a) => (a.id === id ? { ...a, ...part } : a)));
  const order: Bucket[] = ["unsorted", "direct_labor", "overhead_labor", "ga_labor", "fringe", "overhead", "ga", "direct_cost", "unallowable", "ignore"];
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[15px]">{count(accounts.length, "account")} sorted. Change any that landed in the wrong place.</p><button type="button" className="link-btn text-[15px]" onClick={restart}>Use different books</button></div>
      <div className="mt-3 grid gap-4">
        {order.map((b) => {
          const list = accounts.filter((a) => a.bucket === b);
          if (!list.length) return null;
          return (
            <section key={b} className={`panel overflow-hidden ${b === "unsorted" ? "!border-[#e3c48f]" : ""}`} aria-label={BUCKETS[b].name}>
              <div className={`flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line px-4 py-2.5 ${b === "unsorted" ? "bg-warn-wash" : ""}`}>
                <h3 className="font-semibold">{BUCKETS[b].name} <span className="text-sm font-normal text-soft">{BUCKETS[b].help}</span></h3>
                <p className="num font-semibold">{usd(list.reduce((t, a) => t + a.amount, 0))}</p>
              </div>
              <ul className="divide-y divide-line">
                {list.map((a) => {
                  const url = a.rule && ruleUrl(a.rule);
                  return (
                    <li key={a.id} className="grid items-center gap-x-3 gap-y-1 px-4 py-2 sm:grid-cols-[1fr_140px_170px]">
                      <div className="min-w-0"><p className="truncate text-[15px]" title={a.name}>{a.name}</p><p className="text-[13px] text-soft">{a.why}{a.rule && <>, {url ? <a href={url} target="_blank" rel="noreferrer">{a.rule}</a> : a.rule}</>}</p></div>
                      <NumberField kind="usd" digits={0} className="field-small" label={`Amount for ${a.name}`} value={a.amount} onChange={(amount) => patch(a.id, { amount })} />
                      <select className="field field-small" aria-label={`Where ${a.name} belongs`} value={a.bucket} onChange={(e) => patch(a.id, { bucket: e.target.value as Bucket, why: "You chose this", rule: null })}>{CHOICES.map((c) => <option key={c.value} value={c.value}>{c.name}</option>)}</select>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
