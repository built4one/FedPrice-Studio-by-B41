"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StepId } from "@/lib/checks/run";
import type { Partner, Saved, SavedOpportunity } from "@/lib/capture/types";
import type { Bid } from "@/lib/engine/types";
import { usd } from "@/lib/format";
import { propose } from "@/lib/reader/proposal";
import { scan } from "@/lib/reader/scan";
import type { SavedRateSet } from "@/lib/rates/types";
import { STATUS_NAMES, type Status } from "@/lib/status";
import { Lock, Redo, Undo } from "../icons";
import { Costs } from "./costs";
import { People } from "./people";
import { PricePanel } from "./price-panel";
import { PriceStep } from "./price-step";
import { RatesStep } from "./rates-step";
import { Send, type Backend, type History } from "./send";
import { Solicitation, type Reading } from "./solicitation";
import { api, useAutosave, useBid } from "./store";

const STEPS: Array<{ id: StepId; name: string }> = [
  { id: "solicitation", name: "Solicitation" },
  { id: "people", name: "People" },
  { id: "costs", name: "Other costs" },
  { id: "rates", name: "Rates and profit" },
  { id: "price", name: "Price" },
  { id: "send", name: "Review and send" },
];

export interface WorkspaceProps {
  initial: Bid;
  saved: { id: string; rev: number; status: Status; history: History; owner: boolean } | null;
  sets: SavedRateSet[];
  ai: boolean;
  ptw: boolean;
  /** Demo only: keep a copy in this browser and offer an account. */
  onChange?: (b: Bid) => void;
  onReset?: (blank: boolean) => void;
  signUp?: boolean;
  sample?: boolean;
  /** The pipeline opportunity this price is for, with the partners its quotes came from. */
  from?: SavedOpportunity | null;
  partners?: Array<Saved<Partner>>;
}

/** The notice's own text, read like a file someone added. Attachments still have to be added by hand. */
function noticeReading(bid: Bid, from: SavedOpportunity | null | undefined): Reading | null {
  const text = from?.doc.source === "sam" ? from.doc.facts.description.trim() : "";
  if (text.length < 200 || bid.requirements.length || bid.labor.length) return null;
  const pages = [{ doc: "SAM.gov notice", page: "1", text }];
  // Most of it is in the bid already. Show the notice only when it adds something.
  if (!propose(bid, scan(pages)).some((i) => i.accept)) return null;
  return { files: [{ name: "SAM.gov notice", status: "read", pages, scannedPages: [] }], originals: [], pages, ai: null };
}

export function Workspace({ initial, saved, sets, ai, ptw, onChange, onReset, signUp, sample, from, partners }: WorkspaceProps) {
  const [status, setStatus] = useState<Status>(saved?.status ?? "draft");
  const locked = status !== "draft";
  const store = useBid(initial, locked);
  const { bid } = store;
  const [step, setStep] = useState<StepId>("solicitation");
  const [open, setOpen] = useState<string | null>(null);
  const [reading, setReading] = useState<Reading | null>(() => noticeReading(initial, from));
  const [history, setHistory] = useState<History>(saved?.history ?? { versions: [], activity: [] });
  const demoVersions = useRef(new Map<number, Bid>());
  const rev = useRef(saved?.rev ?? 0);
  const id = saved?.id;
  const top = useRef<HTMLDivElement>(null);

  const persist = useCallback(async (doc: Bid) => {
    if (id) rev.current = (await api<{ rev: number }>(`/api/bids/${id}`, "PUT", { rev: rev.current, doc })).rev;
  }, [id]);
  const { state, flush } = useAutosave(bid, persist, Boolean(id) && !locked);
  useEffect(() => onChange?.(bid), [bid, onChange]);

  // The step is part of the address, so refresh and the back button work.
  useEffect(() => {
    const sync = () => {
      const h = location.hash.slice(1) || "solicitation";
      if (STEPS.some((s) => s.id === h)) setStep(h as StepId);
    };
    sync();
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, []);

  const go = useCallback((next: StepId, lines: string[] = []) => {
    if (location.hash !== `#${next}`) pushStep(next);
    setStep(next);
    setOpen(lines[0] ?? null);
    requestAnimationFrame(() => {
      const row = lines[0] && document.getElementById(`line-${lines[0]}`);
      if (row) row.scrollIntoView({ block: "center" });
      else top.current?.scrollIntoView({ block: "start" });
    });
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      // Inside a field the browser's own undo is what people expect.
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [store]);

  const backend: Backend = id
    ? {
        history,
        owner: saved!.owner,
        saveVersion: async (label) => {
          if (!(await flush())) throw new Error("Your last change isn't saved yet, so this version would miss it. Try again in a moment.");
          setHistory(await api<History>(`/api/bids/${id}/versions`, "POST", { label }));
        },
        readVersion: async (n) => (await api<{ doc: Bid }>(`/api/bids/${id}/versions/${n}`)).doc,
        setStatus: async (to) => {
          if (!locked && !(await flush())) throw new Error("Your last change isn't saved yet. Try again in a moment.");
          const r = await api<History & { status: Status; rev: number }>(`/api/bids/${id}/status`, "POST", { to, rev: rev.current });
          rev.current = r.rev;
          setStatus(r.status);
          setHistory({ versions: r.versions, activity: r.activity });
        },
      }
    : {
        history,
        owner: true,
        saveVersion: async (label) => {
          const n = (history.versions[0]?.n ?? 0) + 1;
          demoVersions.current.set(n, bid);
          setHistory((h) => ({ ...h, versions: [{ n, label, total: store.result.total.price, by: null, at: new Date().toISOString() }, ...h.versions] }));
        },
        readVersion: async (n) => demoVersions.current.get(n)!,
        setStatus: null,
      };

  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    // On a phone the tabs scroll sideways, so bring the current one into view.
    const [nav, tab] = [tabs.current, tabs.current?.querySelector<HTMLElement>("[aria-current]")];
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.clientWidth) / 2;
  }, [step]);

  const at = STEPS.findIndex((s) => s.id === step);
  const next = STEPS[at + 1];
  const saveText = !id ? "" : locked ? "" : state.kind === "saved" ? "Saved" : state.kind === "failed" ? "Not saved" : "Saving…";
  return (
    <div className="pb-24 lg:pb-10">
      <div ref={top} className="border-b border-line bg-card">
        <div className="mx-auto max-w-[1320px] px-4">
          {!id && (
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-2 text-[15px]">
              <span className="min-w-60 flex-1">{sample ? "This is a sample bid for a made-up company. Change anything." : "You are trying FedPrice without an account."} Your work stays in this browser.</span>
              {onReset && <button type="button" className="link-btn" onClick={() => onReset(false)}>Reset the sample</button>}
              {onReset && <button type="button" className="link-btn" onClick={() => onReset(true)}>Start a blank bid</button>}
              {signUp && <Link href="/sign-up" className="font-semibold">Create an account</Link>}
            </p>
          )}
          {from && <p className="truncate pt-2.5 text-sm"><Link href={`/pipeline/${from.id}`}>Back to this opportunity in your pipeline</Link></p>}
          <div className="flex items-center gap-2 pt-3">
            <h1 className="min-w-0 flex-1 truncate text-lg" title={bid.basics.title}>{bid.basics.title || "Untitled bid"}</h1>
            {locked && <span className="inline-flex items-center gap-1.5 rounded-md bg-wash px-2 py-1 text-sm font-semibold text-accent"><Lock /> {STATUS_NAMES[status]}</span>}
            {saveText && <span className={`text-sm ${state.kind === "failed" ? "font-semibold text-bad" : "text-soft"}`} role="status">{saveText}</span>}
            {!locked && <button type="button" className="rounded-md p-2 text-soft hover:text-ink" disabled={!store.canUndo} onClick={store.undo} aria-label="Undo" title="Undo"><Undo /></button>}
            {!locked && <button type="button" className="rounded-md p-2 text-soft hover:text-ink" disabled={!store.canRedo} onClick={store.redo} aria-label="Redo" title="Redo"><Redo /></button>}
          </div>
          <nav ref={tabs} aria-label="Steps" className="relative -mx-4 flex overflow-x-auto px-1 [scrollbar-width:none]">
            {STEPS.map((s) => {
              const fixes = store.checks.filter((c) => c.level === "fix" && c.step === s.id).length;
              return (
                <button key={s.id} type="button" aria-current={s.id === step ? "step" : undefined} onClick={() => go(s.id)} className={`flex min-h-11 items-center gap-1.5 border-b-[3px] px-3 text-[15px] whitespace-nowrap ${s.id === step ? "border-accent font-semibold text-ink" : "border-transparent text-soft hover:text-ink"}`}>
                  {s.name}
                  {fixes > 0 && <span className="num grid size-5 place-items-center rounded-full bg-bad text-xs font-bold text-white">{fixes}<span className="sr-only"> to fix</span></span>}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
      <div className="mx-auto grid max-w-[1320px] items-start gap-8 px-4 pt-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {state.kind === "failed" && <p role="alert" className="mb-5 rounded-lg bg-bad-wash px-3 py-2 text-[15px] text-bad">{state.message} {state.final ? <button type="button" className="link-btn !text-bad" onClick={() => location.reload()}>Reload</button> : "Trying again on its own. Keep this page open."}</p>}
          {step === "solicitation" && <Solicitation store={store} locked={locked} reading={reading} setReading={setReading} ai={ai} signedIn={Boolean(id)} filesAt={from?.doc.facts.link || null} />}
          {step === "people" && <People store={store} locked={locked} open={open} setOpen={setOpen} />}
          {step === "costs" && <Costs store={store} locked={locked} open={open} setOpen={setOpen} from={from ?? null} partners={partners ?? []} />}
          {step === "rates" && <RatesStep store={store} locked={locked} sets={sets} demo={!id} />}
          {step === "price" && <PriceStep store={store} locked={locked} ptw={ptw} signedIn={Boolean(id)} reading={reading} />}
          {step === "send" && <Send store={store} locked={locked} status={status} backend={backend} go={go} />}
          {next && <div className="mt-8"><button type="button" className="btn" onClick={() => go(next.id)}>Next: {next.name}</button></div>}
        </div>
        <div className="hidden lg:sticky lg:top-4 lg:block"><PricePanel store={store} go={go} /></div>
      </div>
      <div className="lg:hidden"><MobileBar store={store} go={go} /></div>
    </div>
  );
}

/** Adds a history entry without the page jump that setting location.hash causes. */
const pushStep = (step: StepId) => window.history.pushState(null, "", `#${step}`);

function MobileBar({ store, go }: { store: ReturnType<typeof useBid>; go: (s: StepId, lines?: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const left = store.checks.filter((c) => c.level !== "pass").length;
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card shadow-[0_-4px_16px_rgb(22_34_44/0.08)]">
      {open && <div className="max-h-[65vh] overflow-y-auto p-3"><PricePanel store={store} go={(s, l) => { setOpen(false); go(s, l); }} /></div>}
      <button type="button" className="flex min-h-14 w-full items-center justify-between px-4" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="num text-xl font-bold">{usd(store.result.total.price)}</span>
        <span className="text-[15px] font-semibold text-accent">{open ? "Hide" : left ? `${left} to look at` : "See the price"}</span>
      </button>
    </div>
  );
}
