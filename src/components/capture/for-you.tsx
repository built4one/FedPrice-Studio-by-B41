"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { newest, Row } from "./find";
import type { Index, Listed } from "@/lib/capture/search";
import { codesFor, openFor, shortlist, type Pick } from "@/lib/capture/shortlist";
import { siteAddress, type Quoted, type SiteRead } from "@/lib/capture/site";
import { STATUS_LABELS, Status, type Profile } from "@/lib/capture/types";
import { workKind } from "@/lib/capture/work";
import { count, num } from "@/lib/format";
import { findIndustries, industry, sizeLimit } from "@/lib/reference/naics";
import { STATE_CODES } from "@/lib/reader/scan";
import { Choice, Problem, Tick } from "../fields";
import { api } from "../workspace/store";
import type { Capture } from "./data";
import { NoticeView } from "./notice-view";

const PAGE = 20;
const LOOKED = "fedprice-looked";
interface Props {
  capture: Capture;
  index: Index | null;
  trouble: string | null;
  retry: () => void;
  /** An address typed somewhere else, to read right away. */
  site: string | null;
  onRead: () => void;
  picked: Listed | null;
  onOpen: (id: string) => void;
  onClose: () => void;
  pane: React.RefObject<HTMLDivElement | null>;
  onEnding: () => void;
  onEdit: () => void;
}

/** Contracts chosen for one company, from what its website says and a person confirmed. */
export function ForYou(props: Props) {
  const { capture, index, trouble, retry, site, onRead } = props;
  const { profile } = capture;
  const [read, setRead] = useState<SiteRead | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = async (address: string) => {
    if (!siteAddress(address)) return setError("Enter a website address, such as example.com.");
    setBusy(address.replace(/^https?:\/\//i, "").replace(/\/.*$/, ""));
    setError(null);
    try {
      setRead(await api<SiteRead>("/api/site", "POST", { site: address }));
      setChecking(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  // Once only, even though React runs effects twice while developing.
  const started = useRef<string | null>(null);
  useEffect(() => {
    if (!site || started.current === site) return;
    started.current = site;
    onRead();
    void go(site);
  });

  if (busy) return <p className="pulse mt-10 text-center text-soft" role="status">Reading {busy}…</p>;
  if (!capture.ready) return null;
  if (checking) return <Check read={read} profile={profile} index={index} onCancel={() => setChecking(false)} onSave={async (p) => { await capture.saveProfile(p); setChecking(false); scrollTo(0, 0); }} />;
  if (!profile.offers.length) return <Ask error={error} onGo={go} onType={() => { setRead(null); setError(null); setChecking(true); }} />;
  if (trouble) return <div className="mt-6"><Problem>{trouble} <button type="button" className="link-btn !text-bad" onClick={retry}>Try again</button></Problem></div>;
  if (!index) return <p className="pulse mt-10 text-center text-soft" role="status">Getting every open notice from SAM.gov…</p>;
  return (
    <>
      {error && <div className="mt-4"><Problem>{error}</Problem></div>}
      <List {...props} index={index} onChange={() => { setRead(null); setChecking(true); }} onAgain={() => go(profile.site)} />
    </>
  );
}

function Ask({ error, onGo, onType }: { error: string | null; onGo: (s: string) => void; onType: () => void }) {
  const [address, setAddress] = useState("");
  return (
    <div className="panel mt-6 max-w-3xl p-6">
      <h2 className="text-xl">Get contracts picked for your company</h2>
      <p className="mt-1.5 text-soft">Enter your website. FedPrice reads what you do, your industry codes and your certifications, you check them, and it lists the open contracts worth a look.</p>
      <form className="mt-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); onGo(address); }}>
        <input className="field !min-h-12 min-w-0 flex-1 !text-lg" aria-label="Your website" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="yourcompany.com" maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} />
        <button className="btn !min-h-12 !px-5">Read my site</button>
      </form>
      {error && <div className="mt-3"><Problem>{error}</Problem></div>}
      <p className="mt-3 text-[15px]">No website? <button type="button" className="link-btn" onClick={onType}>Type what you do</button></p>
    </div>
  );
}

/** Shows what the site said, each with its words, for a person to correct before anything is chosen from it. */
function Check({ read, profile, index, onSave, onCancel }: { read: SiteRead | null; profile: Profile; index: Index | null; onSave: (p: Profile) => Promise<void>; onCancel: () => void }) {
  const [offers, setOffers] = useState<string[]>(() => (read ? [...new Set(read.offers.filter((o) => o.main).map((o) => o.text))] : profile.offers));
  const [added, setAdded] = useState<string[]>(() => (read ? [] : profile.offers));
  const [more, setMore] = useState("");
  const [off, setOff] = useState<string[]>([]);
  const [own, setOwn] = useState<string[]>(() => (read ? [] : profile.naics));
  const [code, setCode] = useState("");
  const [statuses, setStatuses] = useState<Status[]>(() => (read ? [...new Set([...profile.statuses, ...read.statuses.filter((s) => s.sure).map((s) => s.status)])] : profile.statuses));
  const [small, setSmall] = useState<Profile["small"]>(read?.small && profile.small === "unsure" ? "yes" : profile.small);
  const [states, setStates] = useState<string[]>(profile.states);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const choices = [...(read?.offers ?? []), ...added.map((text) => ({ text, codes: workKind(text)?.codes ?? [], quote: "", page: -1, main: true }))];
  const open = useMemo(() => new Map(index ? choices.map((o) => [o.text, openFor(index, o.text)]) : []), [index, read, added]);
  const listed = read?.codes.map((c) => c.code) ?? [];
  // Without codes on the site, the usual ones for the ticked work stand in.
  const usual = listed.length || (!read && own.length) ? [] : codesFor(choices.filter((c) => offers.includes(c.text)));
  const codes = [...new Set([...listed, ...own, ...usual])];
  const naics = codes.filter((c) => !off.includes(c));
  const typed = useMemo(() => findIndustries(code, 6), [code]);
  const flip = <T,>(list: T[], x: T, on: boolean) => (on ? [...new Set([...list, x])] : list.filter((y) => y !== x));
  const add = () => {
    const words = more.split(",").map((w) => w.trim().toLowerCase().slice(0, 60)).filter((w) => w.length > 1 && !choices.some((c) => c.text === w));
    setAdded([...added, ...words]);
    setOffers([...new Set([...offers, ...words])]);
    setMore("");
    return words;
  };
  const save = async () => {
    // Someone may type a last kind of work and go straight to the button.
    const final = [...new Set([...offers, ...add()])].slice(0, 24);
    if (!final.length) return setError("Tick or add at least one kind of work.");
    setBusy(true);
    try {
      await onSave({ ...profile, site: read?.site ?? profile.site, company: profile.company || (read?.name ?? "").slice(0, 160), offers: final, words: profile.words || final.join(", ").slice(0, 300), naics: naics.slice(0, 40), statuses, small, states });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const seen = (q: Quoted) => read && q.page >= 0 && <span className="block text-sm text-soft">&ldquo;{q.quote}&rdquo; <a href={read.pages[q.page].url} target="_blank" rel="noreferrer">{q.page === 0 ? "Home page" : /PDF/.test(read.pages[q.page].title) ? "Capability statement" : new URL(read.pages[q.page].url).pathname.replace(/\/$/, "")}</a></span>;
  return (
    <form className="panel mt-6 grid max-w-4xl gap-7 p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div>
        <h2 className="text-xl">{read ? `Here's what ${read.site} says` : "What does your company do?"}</h2>
        <p className="mt-1 text-soft">{read ? `FedPrice read ${count(read.pages.length, "page")}. Untick anything that's wrong and add what's missing.` : "Your list is chosen from this."}</p>
      </div>
      <fieldset>
        <legend className="mb-2 font-semibold">What you do</legend>
        {read && !read.offers.length && <p className="mb-2 text-[15px] text-warn">The site didn&apos;t name any work FedPrice recognized. Add it below.</p>}
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {choices.map((o) => <Tick key={o.text} checked={offers.includes(o.text)} onChange={(on) => setOffers(flip(offers, o.text, on))}><span className="inline-block font-semibold first-letter:uppercase">{o.text}</span>{(open.get(o.text) ?? 0) > 0 && <span className="text-sm text-soft"> {num(open.get(o.text)!)} open now</span>}{seen(o)}</Tick>)}
        </div>
        <div className="mt-3 flex max-w-md gap-2">
          <input className="field" aria-label="Add another kind of work" placeholder="Add another, such as roof repair" maxLength={200} value={more} onChange={(e) => setMore(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
          <button type="button" className="btn btn-plain" onClick={add}>Add</button>
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1 font-semibold">Industry codes (NAICS)</legend>
        <p className="mb-2 text-sm text-soft">{listed.length ? "Listed on your site." : usual.length ? "Your site doesn't list any, so these are the usual ones for that work. Your SAM.gov registration has your real ones." : "The ones on your SAM.gov registration."}</p>
        <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">{codes.map((c) => <Tick key={c} checked={!off.includes(c)} onChange={(on) => setOff(flip(off, c, !on))}>{c} {industry(c)?.name ?? ""}{industry(c) && <span className="block text-sm text-soft">Small is under {sizeLimit(industry(c)!)}</span>}</Tick>)}</div>
        <input className="field mt-3 max-w-md" aria-label="Add an industry code" placeholder="Add a code. Type a number or a word" maxLength={60} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (typed[0]) { setOwn(flip(own, typed[0].code, true)); setCode(""); } } }} />
        {typed.length > 0 && <ul className="mt-1 max-w-md divide-y divide-line rounded-lg border border-line">{typed.map((i) => <li key={i.code}><button type="button" className="w-full px-3 py-2 text-left text-[15px] hover:bg-wash" onClick={() => { setOwn(flip(own, i.code, true)); setOff(flip(off, i.code, false)); setCode(""); }}>{i.code} {i.name}</button></li>)}</ul>}
      </fieldset>
      <div>
        <Choice label="Is your company a small business?" value={small} onChange={setSmall} options={[{ value: "yes", name: "Yes" }, { value: "no", name: "No" }, { value: "unsure", name: "Not sure" }]} />
        {read?.small && seen(read.small)}
      </div>
      <fieldset>
        <legend className="mb-1 font-semibold">Certifications</legend>
        <p className="mb-2 text-sm text-soft">Tick only what you hold today. FedPrice uses these to say what you may bid on.</p>
        <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">{Status.options.map((s) => { const q = read?.statuses.find((x) => x.status === s); return <Tick key={s} checked={statuses.includes(s)} onChange={(on) => setStatuses(flip(statuses, s, on))}>{STATUS_LABELS[s]}{q && seen(q)}</Tick>; })}</div>
      </fieldset>
      <div>
        <label className="label max-w-xs">Where do you work?<select className="field" value="" onChange={(e) => e.target.value && setStates(flip(states, e.target.value, true))}><option value="">{states.length ? "Add another state" : "Anywhere"}</option>{STATE_CODES.filter((s) => !states.includes(s)).map((s) => <option key={s}>{s}</option>)}</select></label>
        <p className="mt-1.5 text-sm text-soft">Pick states only if you can&apos;t work outside them.</p>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">{[...new Set([...states, ...(read?.states.map((s) => s.state) ?? [])])].map((s) => <Tick key={s} checked={states.includes(s)} onChange={(on) => setStates(flip(states, s, on))}>{s}</Tick>)}</div>
      </div>
      {error && <Problem>{error}</Problem>}
      <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy}>{busy ? "Saving…" : "Show my contracts"}</button><button type="button" className="btn btn-plain" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

function List({ capture, index, picked, onOpen, onClose, pane, onEnding, onEdit, onChange, onAgain }: Props & { index: Index; onChange: () => void; onAgain: () => void }) {
  const { profile } = capture;
  const [stage, setStage] = useState<"now" | "early">("now");
  const [only, setOnly] = useState<string | null>(null);
  const [max, setMax] = useState(PAGE);
  const found = useMemo(() => shortlist(index, profile), [index, profile]);
  // What was new when the page opened stays marked while it is open.
  const [since] = useState(() => { try { return localStorage.getItem(LOOKED) ?? ""; } catch { return ""; } });
  useEffect(() => {
    // Kept in this browser because it is about one person, not the company.
    try { localStorage.setItem(LOOKED, newest(index)); } catch { /* Then nothing is marked new. */ }
  }, [index]);
  const isNew = (p: Pick) => since !== "" && p.n.posted > since;
  const all = found[stage];
  const list = only ? all.filter((p) => p.offers.includes(only)) : all;
  const shown = picked ?? list[0]?.n ?? null;
  const fresh = found.now.filter(isNew).length;
  const chips = profile.offers.map((o) => [o, all.filter((p) => p.offers.includes(o)).length] as const).filter(([, n]) => n > 0);
  const out = [found.barred > 0 && `${num(found.barred)} you can't bid as the prime`, found.late > 0 && `${num(found.late)} closing within three days or with a company already picked`].filter(Boolean).join(", and ");
  const pick = (f: () => void) => { f(); setMax(PAGE); onClose(); };
  return (
    <>
      <div className={picked ? "hidden lg:block" : ""}>
        <h2 className="mt-5 text-xl">Worth a look for {profile.company || profile.site || "your company"}</h2>
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[15px]">{fresh > 0 && <strong className="text-accent">{num(fresh)} new since your last visit</strong>}<button type="button" className="link-btn" onClick={onChange}>Change what you do</button>{profile.site && <button type="button" className="link-btn" onClick={onAgain}>Read {profile.site} again</button>}{profile.receipts === null && profile.employees === null && <button type="button" className="link-btn" onClick={onEdit}>Add your size for exact limits</button>}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Narrow the list">
          <Chip on={stage === "now"} onClick={() => pick(() => { setStage("now"); setOnly(null); })}>Taking offers <N n={found.now.length} /></Chip>
          <Chip on={stage === "early"} onClick={() => pick(() => { setStage("early"); setOnly(null); })}>Coming up <N n={found.early.length} /></Chip>
          {chips.length > 1 && <span className="mx-1 hidden h-6 border-l border-line sm:block" aria-hidden />}
          {chips.length > 1 && chips.map(([o, n]) => <Chip key={o} on={only === o} onClick={() => pick(() => setOnly(only === o ? null : o))}><span className="inline-block first-letter:uppercase">{o}</span> <N n={n} /></Chip>)}
        </div>
      </div>
      <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className={picked ? "hidden lg:block" : ""}>
          {stage === "early" && <p className="mb-3 text-[15px] text-soft">Early notices. Answering one lets the office know you exist before it decides who can bid.</p>}
          {list.length === 0 ? (
            <div className="panel p-5"><p className="font-semibold">{stage === "now" ? "Nothing open fits right now." : "No early notices fit right now."}</p><p className="mt-1 text-[15px] text-soft">SAM.gov&apos;s list changes every day. {stage === "now" && found.early.length > 0 ? "Look at what is coming up, or add another kind of work." : "Add another kind of work to see more."}</p></div>
          ) : (
            <ul className="panel divide-y divide-line overflow-hidden">
              {list.slice(0, max).map((p) => <Row key={p.n.id} h={p} index={index} on={shown?.id === p.n.id} fresh={isNew(p)} saved={capture.opportunities.some((o) => o.doc.facts.noticeId === p.n.id)} onOpen={onOpen} why={p.offers.length ? `Matches ${p.offers.slice(0, 3).join(", ")}` : `Your industry code, ${p.n.naics}`} />)}
            </ul>
          )}
          {list.length > max && <button type="button" className="btn btn-plain mt-3 w-full" onClick={() => setMax(max + PAGE)}>Show more</button>}
          {!only && found.total[stage] > all.length && <p className="mt-3 text-sm text-soft">These are the closest {num(all.length)} of {num(found.total[stage])} that could fit. <button type="button" className="link-btn" onClick={onChange}>Untick a few kinds of work</button> to see further down.</p>}
          {out && <p className="mt-3 text-sm text-soft">Left out: {out}.</p>}
          <p className="mt-3 text-[15px]"><button type="button" className="link-btn" onClick={onEnding}>See contracts in your industries that end soon</button></p>
        </div>
        <div ref={pane} className={`panel lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto ${picked ? "" : "hidden lg:block"}`}>
          {picked && <button type="button" className="link-btn px-5 pt-4 sm:px-6 lg:hidden" onClick={onClose}>Back to the list</button>}
          {shown ? <NoticeView n={shown} index={index} capture={capture} wait={!picked} /> : <p className="p-6 text-soft">Pick a notice to read it here.</p>}
        </div>
      </div>
    </>
  );
}
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-9 rounded-md border px-3 text-[15px] ${on ? "border-accent bg-wash font-semibold" : "border-line bg-card hover:border-soft"}`}>{children}</button>;
const N = ({ n }: { n: number }) => <span className="font-normal text-soft">{num(n)}</span>;
