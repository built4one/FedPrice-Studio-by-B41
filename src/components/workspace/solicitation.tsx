"use client";
import { useMemo, useRef, useState } from "react";
import type { ReadFile, SourcePage } from "@/lib/documents/types";
import type { Bid, Quote } from "@/lib/engine/types";
import { count } from "@/lib/format";
import type { CheckedReading } from "@/lib/reader/ai";
import { applyItems, EVALUATIONS, GROUPS, propose, SET_ASIDES, type Item } from "@/lib/reader/proposal";
import { scan, STATE_CODES } from "@/lib/reader/scan";
import { clause } from "@/lib/reference/clauses";
import { Choice, NumberField, Problem, Tick } from "../fields";
import { File as FileIcon } from "../icons";
import { api, type BidStore } from "./store";

/** What was read in this browser tab. It lives here, not on a server, and goes away when the tab closes. */
export interface Reading {
  files: ReadFile[];
  originals: File[];
  pages: SourcePage[];
  ai: CheckedReading | null;
}

const ACCEPT = ".pdf,.docx,.xlsx,.xlsm,.pptx,.txt,.csv,.html,.htm,.zip";

export function Solicitation({ store, locked, reading, setReading, ai, signedIn, filesAt }: { store: BidStore; locked: boolean; /** SAM.gov page the files are on, for a bid that came from the pipeline. */ filesAt: string | null; reading: Reading | null; setReading: (r: Reading | null) => void; ai: boolean; signedIn: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const read = async (list: File[]) => {
    if (!list.length) return;
    setError(null);
    setDone(null);
    setBusy(`Reading ${count(list.length, "file")}…`);
    try {
      const { expandArchives, readFile } = await import("@/lib/documents/extract");
      const inputs = await Promise.all(list.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
      const files: ReadFile[] = [];
      for (const f of expandArchives(inputs)) {
        setBusy(`Reading ${f.name}…`);
        files.push(await readFile(f));
      }
      // Adding an amendment later joins the files already read.
      const names = new Set(files.map((f) => f.name));
      const all = [...(reading?.files ?? []).filter((f) => !names.has(f.name)), ...files];
      const pages = all.flatMap((f) => f.pages);
      if (!pages.length) setError("No text was found in these files. If they are scans, run text recognition (OCR) on them first.");
      setReading({ files: all, originals: [...(reading?.originals ?? []).filter((f) => !list.some((x) => x.name === f.name)), ...list], pages, ai: null });
    } catch (e) {
      setError(e instanceof Error && /ZIP/.test(e.message) ? e.message : "These files could not be opened. They may be damaged or password protected.");
    } finally {
      setBusy(null);
    }
  };
  const readSample = async () => {
    try {
      const r = await fetch("/sample-solicitation.pdf");
      if (!r.ok) throw new Error();
      await read([new File([await r.blob()], "Sample solicitation.pdf", { type: "application/pdf" })]);
    } catch {
      setError("The sample could not be loaded. Check your connection.");
    }
  };
  const usePasted = () => {
    const pages = (text ?? "").split(/\f/).map((t, i) => ({ doc: "Pasted text", page: String(i + 1), text: t.trim() })).filter((p) => p.text);
    setDone(null);
    setReading({ files: [{ name: "Pasted text", status: "read", pages, scannedPages: [] }], originals: [], pages, ai: null });
    setText(null);
  };
  const askAi = async () => {
    if (!reading) return;
    setBusy("Reading the work with AI. This can take a minute or two…");
    setError(null);
    try {
      const r = await api<{ reading: CheckedReading; skipped: number }>("/api/read", "POST", { pages: reading.pages });
      setReading({ ...reading, ai: r.reading });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="sol-h">
      <h2 id="sol-h" className="text-2xl">Start with the solicitation</h2>
      <p className="mt-1 max-w-2xl text-soft">Add the files and FedPrice pulls out the dates, periods, line items, hours and the clauses that change your price. You approve each one before it goes into the bid.</p>
      {filesAt && !locked && !reading?.originals.length && <p className="mt-3 max-w-2xl rounded-lg bg-wash px-3 py-2 text-[15px]">The facts from the notice are already in. Next, <a href={filesAt} target="_blank" rel="noreferrer">download the files from its SAM.gov page</a> and add them here.</p>}

      {!locked && (
        <div
          className={`mt-5 rounded-xl border-2 border-dashed p-6 text-center ${over ? "border-accent bg-wash" : "border-[#b9c0b8] bg-card"}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void read([...e.dataTransfer.files]); }}
        >
          {busy ? <p className="pulse py-3 font-semibold" role="status">{busy}</p> : (
            <>
              <button type="button" className="btn" onClick={() => input.current?.click()}>{reading ? "Add more files or an amendment" : "Choose files"}</button>
              <p className="mt-2 text-[15px]">or drop them here. PDF, Word, Excel, PowerPoint or ZIP.</p>
              <p className="mt-1 text-sm text-soft">Files are read on your computer. They are not uploaded.</p>
              <p className="mt-2 flex flex-wrap justify-center gap-x-5"><button type="button" className="link-btn text-sm" onClick={() => setText(text === null ? "" : null)}>{text === null ? "Paste text instead" : "Don't paste text"}</button>{!signedIn && !reading && <button type="button" className="link-btn text-sm" onClick={readSample}>Try it on a sample solicitation</button>}</p>
            </>
          )}
          <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label="Solicitation files" onChange={(e) => { void read([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </div>
      )}
      {text !== null && (
        <div className="mt-3 grid gap-2">
          <textarea className="field min-h-40" autoFocus aria-label="Solicitation text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the solicitation here" />
          <button type="button" className="btn justify-self-start" disabled={text.trim().length < 40} onClick={usePasted}>Read this text</button>
        </div>
      )}
      {error && <div className="mt-3"><Problem>{error}</Problem></div>}
      {done && <p role="status" className="mt-3 rounded-lg bg-wash px-3 py-2 text-[15px]">{done}</p>}

      {reading && (
        <ul className="mt-4 grid gap-1.5 text-[15px]">
          {reading.files.map((f) => (
            <li key={f.name} className="flex flex-wrap items-center gap-x-2">
              <span className="text-soft"><FileIcon /></span><span className="font-semibold break-all">{f.name}</span>
              <span className="text-soft">{f.status === "read" ? count(f.pages.length, "page") : ""}</span>
              {f.note && <span className="w-full pl-6 text-sm text-warn">{f.note}</span>}
            </li>
          ))}
        </ul>
      )}
      {reading && !locked && reading.pages.length > 0 && (
        <>
          {ai && !reading.ai && !busy && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-card p-3">
              <p className="min-w-60 flex-1 text-[15px]"><strong>Want the roles and travel suggested too?</strong> {signedIn ? "This sends the text to an AI service. Don't use it on controlled information (CUI) unless your company allows it." : "Sign in to use the AI reader."}</p>
              {signedIn && <button type="button" className="btn btn-plain" onClick={askAi}>Read the work with AI</button>}
            </div>
          )}
          {!done && !busy && <Findings key={`${reading.pages.length}-${reading.ai ? 1 : 0}`} store={store} reading={reading} onUse={(n) => setDone(`Added ${count(n, "item")} to your bid. Undo is at the top if you want to go back.`)} />}
        </>
      )}
      <About store={store} locked={locked} />
      <Clauses bid={store.bid} />
    </section>
  );
}

function Source({ source }: { source: Quote }) {
  return (
    <details className="text-sm">
      <summary className="text-soft">{source.doc}, page {source.page}{!source.verified && <strong className="ml-1 text-bad">These words were not found in the file</strong>}</summary>
      <blockquote className="mt-1 border-l-2 border-line pl-3 whitespace-pre-line">{source.quote}</blockquote>
    </details>
  );
}

function Findings({ store, reading, onUse }: { store: BidStore; reading: Reading; onUse: (n: number) => void }) {
  // Worked out once per reading, so ticking a box never reshuffles the list.
  const [items] = useState<Item[]>(() => propose(store.bid, scan(reading.pages), reading.ai));
  const [picked, setPicked] = useState(() => new Set(items.filter((i) => i.accept).map((i) => i.id)));
  const toggle = (ids: string[], on: boolean) => setPicked((s) => { const n = new Set(s); ids.forEach((i) => (on ? n.add(i) : n.delete(i))); return n; });
  if (!items.length) return <p className="mt-4 rounded-lg bg-warn-wash px-3 py-2 text-[15px]">Nothing about pricing was found in this text. Fill in the details below by hand.</p>;
  const chosen = items.filter((i) => picked.has(i.id));
  const use = () => {
    store.change((b) => applyItems(b, chosen));
    onUse(chosen.length);
  };
  return (
    <div className="panel mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h3 className="text-lg">Found in the solicitation</h3>
        <button type="button" className="btn" disabled={!chosen.length} onClick={use}>Use {count(chosen.length, "item")}</button>
      </div>
      {reading.ai && <p className="border-b border-line px-4 py-3 text-[15px]">{reading.ai.summary}</p>}
      {GROUPS.map((g) => {
        const group = items.filter((i) => i.group === g);
        if (!group.length) return null;
        const all = group.every((i) => picked.has(i.id));
        return (
          <fieldset key={g} className="border-b border-line px-4 py-3 last:border-0">
            <legend className="sr-only">{g}</legend>
            <div className="flex items-center justify-between gap-3"><h4 className="font-semibold" aria-hidden>{g}</h4>{group.length > 2 && <button type="button" className="link-btn text-sm" onClick={() => toggle(group.map((i) => i.id), !all)}>{all ? "Untick all" : "Tick all"}</button>}</div>
            <ul className="mt-1 grid gap-2.5">
              {group.map((i) => (
                <li key={i.id} className="grid grid-cols-[auto_1fr] gap-x-3">
                  <input id={i.id} type="checkbox" className="mt-1" checked={picked.has(i.id)} onChange={(e) => toggle([i.id], e.target.checked)} />
                  <div className="min-w-0">
                    <label htmlFor={i.id} className="block text-[15px]">
                      {i.label && <strong>{i.label}{g === "Clauses that change your price" ? "" : ": "}</strong>}
                      {g === "Clauses that change your price" ? <span className="text-soft"> {i.value}</span> : i.value}
                      {i.suggested && <span className="ml-2 rounded bg-warn-wash px-1.5 text-[13px] text-warn">Suggested, not stated</span>}
                      {i.current && <span className="block text-sm text-warn">Now: {i.current}</span>}
                    </label>
                    {i.note && <p className="text-sm text-soft">{i.note}</p>}
                    {i.source && <Source source={i.source} />}
                  </div>
                </li>
              ))}
            </ul>
          </fieldset>
        );
      })}
      {reading.ai && reading.ai.questions.length > 0 && (
        <div className="border-t border-line px-4 py-3">
          <h4 className="font-semibold">Worth asking the contracting officer</h4>
          <ul className="mt-1 list-disc pl-5 text-[15px]">{reading.ai.questions.map((q) => <li key={q}>{q}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

function About({ store, locked }: { store: BidStore; locked: boolean }) {
  const { bid, change } = store;
  const b = bid.basics;
  const set = <K extends keyof Bid["basics"]>(k: K, v: Bid["basics"][K]) => change((x) => ({ ...x, basics: { ...x.basics, [k]: v } }), `basics.${k}`);
  const text = (k: "title" | "solicitation" | "agency", name: string, max: number, className = "") => <label className={`label ${className}`}>{name}<input className="field" disabled={locked} maxLength={max} value={b[k]} onChange={(e) => set(k, e.target.value)} /></label>;
  const date = (k: "dueDate" | "startDate", name: string) => <label className="label">{name}<input type="date" className="field" disabled={locked} value={b[k] ?? ""} onChange={(e) => set(k, e.target.value || null)} /></label>;
  const pick = <K extends "setAside" | "evaluation" | "work">(k: K, name: string, options: Record<Bid["basics"][K], string>) => <label className="label">{name}<select className="field" disabled={locked} value={b[k]} onChange={(e) => set(k, e.target.value as Bid["basics"][K])}>{(Object.entries(options) as Array<[string, string]>).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
  return (
    <div className="panel mt-6 p-4">
      <h3 className="text-lg">About this bid</h3>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-4">
        <Choice label="What are you sending?" value={b.kind} disabled={locked} onChange={(v) => set("kind", v)} options={[{ value: "firm", name: "A firm price" }, { value: "rough", name: "A rough estimate (ROM)" }]} />
        <Choice label="Who are you sending it to?" value={b.role} disabled={locked} onChange={(v) => set("role", v)} options={[{ value: "prime", name: "The Government" }, { value: "sub", name: "A prime contractor" }]} />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {text("title", "Title", 300, "sm:col-span-2 lg:col-span-3")}
        {text("solicitation", "Solicitation number", 80)}
        {text("agency", "Agency", 200)}
        <label className="label">Place of work<select className="field" disabled={locked} value={b.state ?? ""} onChange={(e) => set("state", e.target.value || null)}><option value="">Not set</option>{STATE_CODES.map((s) => <option key={s}>{s}</option>)}</select></label>
        {date("dueDate", "Offers due")}
        {date("startDate", "Work starts")}
        <label className="label">NAICS code<input className="field" inputMode="numeric" disabled={locked} maxLength={6} value={b.naics} onChange={(e) => set("naics", e.target.value.replace(/\D/g, ""))} /></label>
        {pick("setAside", "Set-aside", SET_ASIDES)}
        {pick("evaluation", "How offers are judged", EVALUATIONS)}
        {pick("work", "Kind of work", { services: "Services", supplies: "Supplies", construction: "General construction", trade: "Special trade construction", research: "Research and development" })}
        <label className="label">Government&apos;s stated budget<NumberField kind="usd" digits={0} blank="Not stated" label="Stated budget" disabled={locked} value={b.statedBudget ?? 0} onChange={(v) => set("statedBudget", v > 0 ? v : null)} /></label>
        {b.kind === "rough" && <label className="label">How rough, plus or minus<NumberField kind="percent" digits={0} max={95} label="Range of the estimate" disabled={locked} value={b.roughSpread} onChange={(v) => set("roughSpread", v)} /></label>}
      </div>
      <div className="mt-4 grid gap-2">
        <Tick checked={b.department === "defense"} disabled={locked} onChange={(v) => set("department", v ? "defense" : "civilian")}>The buyer is the Department of Defense, NASA or the Coast Guard</Tick>
        <Tick checked={!b.competed} disabled={locked} onChange={(v) => set("competed", !v)}>This is sole source: nobody else is bidding</Tick>
      </div>
    </div>
  );
}

function Clauses({ bid }: { bid: Bid }) {
  const found = useMemo(() => bid.clauses.map((c) => ({ ...c, clause: clause(c.key) })).filter((c) => c.clause), [bid.clauses]);
  if (!found.length) return null;
  return (
    <div className="panel mt-5">
      <h3 className="px-4 pt-4 text-lg">Clauses that change your price</h3>
      <ul className="mt-2 divide-y divide-line">
        {found.map((c) => (
          <li key={c.key} className="px-4 py-3">
            <p><strong>{c.clause!.name}</strong> <span className="text-sm text-soft">{c.clause!.ref}</span></p>
            <p className="text-[15px]">{c.clause!.meaning}</p>
            <Source source={c.source} />
          </li>
        ))}
      </ul>
    </div>
  );
}
