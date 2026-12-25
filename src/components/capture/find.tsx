"use client";
import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { hasProfile, setAsideRule } from "@/lib/capture/fit";
import { takesOffers, KINDS, WORK } from "@/lib/capture/notices";
import { agencies, EMPTY_QUERY, fromParams, search, toParams, type Hit, type Index, type Query } from "@/lib/capture/search";
import { looksLikeSite } from "@/lib/capture/site";
import type { Profile } from "@/lib/capture/types";
import { newId } from "@/lib/engine/new-bid";
import { count, num, shortDate } from "@/lib/format";
import { STATE_CODES } from "@/lib/reader/scan";
import { Problem, Tick } from "../fields";
import { Close } from "../icons";
import { Due, FitLabel } from "./bits";
import { useCapture, useNotices, type CaptureData } from "./data";
import { Ending } from "./ending";
import { ForYou } from "./for-you";
import { NoticeView } from "./notice-view";
import { ProfileForm } from "./profile-form";

const PAGE = 40;
export const newest = (i: Index) => i.all.reduce((t, n) => (n.posted > t ? n.posted : t), "");

type Tab = "you" | "open" | "ending";
const TABS: Array<[Tab, string]> = [["you", "For you"], ["open", "Open now"], ["ending", "Contracts ending soon"]];
const tabIn = (p: URLSearchParams): Tab => TABS.find(([t]) => t === p.get("tab"))?.[0] ?? "open";

export function Find({ data, start }: { data: CaptureData | null; start: string }) {
  const first = new URLSearchParams(start);
  const capture = useCapture(data);
  const { profile } = capture;
  const { index, error, retry } = useNotices();
  // Someone who typed their web address into a search box wants it read, not searched for.
  const [site, setSite] = useState<string | null>(() => (looksLikeSite(first.get("q") ?? "") ? first.get("q")!.trim() : null));
  const [q, setQ] = useState<Query>(() => (site ? { ...fromParams(first), text: "" } : fromParams(first)));
  const [id, setId] = useState<string | null>(first.get("n"));
  const [tab, setTab] = useState<Tab>(site ? "you" : tabIn(first));
  const [filters, setFilters] = useState(false);
  const [editing, setEditing] = useState(false);
  const [max, setMax] = useState(PAGE);
  const [loose, setLoose] = useState(false);
  const [carried, setCarried] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const late = useDeferredValue(q);
  const found = useMemo(() => (index ? search(index, late, profile) : null), [index, late, profile]);
  const names = useMemo(() => (index ? agencies(index) : []), [index]);
  const change = (patch: Partial<Query>) => { setQ((x) => ({ ...x, ...patch })); setMax(PAGE); setNote(null); if ("text" in patch) setLoose(false); };

  // The search is part of the address, so it can be shared, saved and reached with the back button.
  const url = useCallback((over: { id?: string | null; tab?: string } = {}) => {
    const p = toParams(q);
    const n = over.id === undefined ? id : over.id;
    const t = over.tab ?? tab;
    if (t !== "open") p.set("tab", t);
    if (n && t !== "ending") p.set("n", n);
    return `/find${p.size ? `?${p}` : ""}`;
  }, [q, id, tab]);
  useEffect(() => {
    if (url() !== location.pathname + location.search) window.history.replaceState(null, "", url());
  }, [url]);
  useEffect(() => {
    const back = () => {
      const p = new URLSearchParams(location.search);
      setQ(fromParams(p));
      setId(p.get("n"));
      setTab(tabIn(p));
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  // Someone whose company is known lands on their own list, unless a link asked for something else.
  const landed = useRef(start !== "" || site !== null);
  useEffect(() => {
    if (!capture.ready || landed.current) return;
    landed.current = true;
    if (profile.offers.length) setTab("you");
  }, [capture.ready, profile]);
  const pane = useRef<HTMLDivElement>(null);
  const open = (n: string) => {
    // On a phone the notice covers the list, so the back button should bring the list back.
    if (!matchMedia("(min-width: 64rem)").matches) { window.history.pushState(null, "", url({ id: n })); scrollTo(0, 0); }
    else pane.current?.scrollTo(0, 0);
    setId(n);
  };

  const picked = id ? (index?.all.find((n) => n.id === id) ?? null) : null;
  const list = found ? (loose ? [...found.hits, ...found.loose] : found.hits) : [];
  const shown = picked ?? list[0]?.n ?? null;
  const rated = hasProfile(profile);
  const active = [q.naics.length > 0, q.state, q.work, q.agency, q.setAside, q.stage !== "now"].filter(Boolean).length;

  const readSite = () => {
    setSite(q.text.trim());
    change({ text: "" });
    setId(null);
    setTab("you");
  };
  const saveSearch = async () => {
    const query = toParams({ ...q, since: "" }).toString();
    const name = [q.text.trim() || (q.naics.length ? q.naics.join(", ") : WORK[q.work || "unknown"]), q.state, q.setAside && setAsideRule({ small: "SBA", "8a": "8A", hubzone: "HZC", sdvosb: "SDVOSBC", wosb: "WOSB", open: "NONE" }[q.setAside]).name].filter(Boolean).join(", ").slice(0, 80);
    try {
      await capture.saveProfile({ ...profile, searches: [{ id: newId("s"), name, query, seen: index ? newest(index) : "" }, ...profile.searches.filter((s) => s.query !== query)].slice(0, 30) });
      setNote("Saved. It shows how many are new each time you come back.");
    } catch (e) {
      setNote((e as Error).message);
    }
  };
  const canSave = (q.text.trim() || active > 0) && !profile.searches.some((s) => s.query === toParams({ ...q, since: "" }).toString());

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-6">
      <div className={picked && tab !== "ending" ? "hidden lg:block" : ""}>
        <h1 className="text-3xl">Find work</h1>
        <div role="tablist" aria-label="What to look through" className="mt-3 flex gap-1 border-b border-line">
          {TABS.map(([t, name]) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setCarried(""); setId(null); setTab(t); }} className={`min-h-11 whitespace-nowrap border-b-[3px] px-2 sm:px-3 text-[15px] ${tab === t ? "border-accent font-semibold" : "border-transparent text-soft hover:text-ink"}`}>{name}</button>)}
        </div>
      </div>
      {tab === "ending" ? <Ending capture={capture} about={carried} /> : tab === "you" ? (
        <ForYou capture={capture} index={index} trouble={error} retry={retry} site={site} onRead={() => setSite(null)} picked={picked} onOpen={open} onClose={() => setId(null)} pane={pane} onEnding={() => { setCarried(""); setTab("ending"); }} onEdit={() => setEditing(true)} />
      ) : (
        <>
          <div className={picked ? "hidden lg:block" : ""}>
            <form role="search" className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (looksLikeSite(q.text)) readSite(); else (document.activeElement as HTMLElement | null)?.blur(); }}>
              <input type="search" className="field !min-h-12 !text-lg" aria-label="Search open federal work" placeholder="What do you do? Try janitorial, help desk or 541512" maxLength={200} value={q.text} onChange={(e) => change({ text: e.target.value })} />
              {looksLikeSite(q.text) && <button className="btn !min-h-12 flex-none">Read this site</button>}
              <button type="button" className="btn btn-plain !min-h-12 lg:hidden" aria-expanded={filters} onClick={() => setFilters(!filters)}>Filters{active > 0 && ` (${active})`}</button>
            </form>
            <div className={`mt-3 gap-2 sm:grid-cols-3 lg:grid lg:grid-cols-6 ${filters ? "grid" : "hidden"}`}>
              <Pick label="Stage" value={q.stage} onChange={(v) => change({ stage: v as Query["stage"] })} options={[["now", "Taking offers"], ["early", "Coming up"], ["all", "Every notice"]]} />
              <Pick label="Kind of work" value={q.work} onChange={(v) => change({ work: v as Query["work"] })} options={[["", "Any work"], ...(["services", "supplies", "construction", "research", "lease"] as const).map((w) => [w, WORK[w]] as [string, string])]} />
              <Pick label="Set-aside" value={q.setAside} onChange={(v) => change({ setAside: v as Query["setAside"] })} options={[["", "Any set-aside"], ["small", "Small business"], ["8a", "8(a)"], ["hubzone", "HUBZone"], ["sdvosb", "Service-disabled veteran"], ["wosb", "Women-owned"], ["open", "Open to everyone"]]} />
              <Pick label="State" value={q.state} onChange={(v) => change({ state: v })} options={[["", "Any state"], ...STATE_CODES.map((s) => [s, s] as [string, string])]} />
              <Pick label="Industry" value={q.naics.join(",")} onChange={(v) => change({ naics: v ? v.split(",") : [] })} options={[["", "Any industry"], ...(profile.naics.length > 1 ? [[profile.naics.join(","), "All of my industries"] as [string, string]] : []), ...[...new Set([...profile.naics, ...(q.naics.length === 1 ? q.naics : [])])].map((c) => [c, c] as [string, string])]} />
              <Pick label="Agency" value={q.agency} onChange={(v) => change({ agency: v })} options={[["", "Any agency"], ...names.map(([a, n]) => [a, `${a} (${num(n)})`] as [string, string])]} />
            </div>
            {capture.ready && (
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px]">
                {rated ? <><Tick checked={q.mine} onChange={(mine) => change({ mine })}>Hide what I can&apos;t bid as the prime</Tick><button type="button" className="link-btn" onClick={() => setEditing(true)}>Edit my company</button></>
                  : <p><button type="button" className="link-btn" onClick={() => setTab("you")}>Enter your website</button> and FedPrice picks contracts for you, or <button type="button" className="link-btn" onClick={() => setEditing(true)}>tell it about your company</button>.</p>}
              </div>
            )}
            {index && profile.searches.length > 0 && <Searches index={index} profile={profile} current={toParams({ ...q, since: "" }).toString()} onRun={(s, fresh) => {
              setQ({ ...fromParams(new URLSearchParams(s.query)), ...(fresh ? { since: s.seen, sort: "new" as const } : {}) });
              setMax(PAGE);
              setId(null);
              if (fresh) void capture.saveProfile({ ...profile, searches: profile.searches.map((x) => (x.id === s.id ? { ...x, seen: newest(index) } : x)) }).catch(() => undefined);
            }} onRemove={(sid) => void capture.saveProfile({ ...profile, searches: profile.searches.filter((x) => x.id !== sid) }).catch((e: Error) => setNote(e.message))} />}
          </div>

          {error ? <div className="mt-6"><Problem>{error} <button type="button" className="link-btn !text-bad" onClick={retry}>Try again</button></Problem></div>
            : !found ? <p className="pulse mt-10 text-center text-soft" role="status">Getting every open notice from SAM.gov…</p> : (
              <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <div className={picked ? "hidden lg:block" : ""}>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p className="text-[15px]" role="status"><strong>{count(list.length, "notice")}</strong>{q.since && <> since {shortDate(q.since.slice(0, 10))}. <button type="button" className="link-btn" onClick={() => change({ since: "", sort: "best" })}>Show all</button></>}</p>
                    <span className="flex items-center gap-4">
                      {canSave && <button type="button" className="link-btn text-[15px]" onClick={saveSearch}>Save this search</button>}
                      <select className="field field-small !w-auto" aria-label="Sort by" value={q.sort} onChange={(e) => change({ sort: e.target.value as Query["sort"] })}><option value="best">Best match</option><option value="due">Due soonest</option><option value="new">Newest</option></select>
                    </span>
                  </div>
                  {note && <p className="mt-1 text-[15px] text-accent" role="status">{note}</p>}
                  {found.also.length > 0 && <p className="mt-1 text-sm text-soft">Also looked for {found.also.slice(0, 5).join(", ")}. Put words in &quot;quotes&quot; to match them exactly.</p>}
                  {found.noPlace > 0 && <p className="mt-1 text-sm text-soft">{num(found.noPlace)} more match but don&apos;t say where the work is. <button type="button" className="link-btn" onClick={() => change({ state: "" })}>Include every state</button></p>}
                  {list.length === 0 ? <Nothing q={q} change={change} index={index!} profile={profile} running={() => { setCarried(q.text.replace(/"/g, "").trim()); setTab("ending"); }} /> : (
                    <ul className="panel mt-3 divide-y divide-line overflow-hidden">
                      {list.slice(0, max).map((h) => <Row key={h.n.id} h={h} index={index!} on={shown?.id === h.n.id} saved={capture.opportunities.some((o) => o.doc.facts.noticeId === h.n.id)} onOpen={open} />)}
                    </ul>
                  )}
                  {list.length > max && <button type="button" className="btn btn-plain mt-3 w-full" onClick={() => setMax(max + PAGE)}>Show more</button>}
                  {!loose && found.loose.length > 0 && <p className="mt-3 text-[15px]"><button type="button" className="link-btn" onClick={() => setLoose(true)}>Show {num(found.loose.length)} more that only mention it</button> <span className="text-sm text-soft">Often it&apos;s in standard clauses.</span></p>}
                  <p className="mt-3 text-sm text-soft">From SAM.gov&apos;s public list of {shortDate(index!.asOf)}, which it replaces daily. Your searches run in this browser and aren&apos;t sent anywhere.</p>
                </div>
                <div ref={pane} className={`panel lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto ${picked ? "" : "hidden lg:block"}`}>
                  {picked && <button type="button" className="link-btn px-5 pt-4 sm:px-6 lg:hidden" onClick={() => setId(null)}>Back to the list</button>}
                  {shown ? <NoticeView n={shown} index={index!} capture={capture} wait={!picked} /> : <p className="p-6 text-soft">Pick a notice to read it here.</p>}
                </div>
              </div>
            )}
        </>
      )}
      {id && index && !picked && tab !== "ending" && <p className="mt-4 text-[15px] text-warn">The notice in this link has closed or been taken down. <Link href="/find" onClick={() => setId(null)}>Clear it</Link></p>}
      <ProfileForm open={editing} onClose={() => setEditing(false)} profile={profile} index={index} onSave={capture.saveProfile} />
    </div>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]> }) {
  return <select className={`field field-small ${value && value !== "now" ? "!border-accent !bg-wash font-semibold" : ""}`} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select>;
}

export function Row({ h, index, on, saved, onOpen, why, fresh }: { h: Hit; index: Index; on: boolean; saved: boolean; onOpen: (id: string) => void; why?: string; fresh?: boolean }) {
  const { n, fit: f } = h;
  const aside = setAsideRule(n.setAside, index.setAsides[n.setAside]).name;
  return (
    <li>
      <button type="button" aria-current={on || undefined} onClick={() => onOpen(n.id)} className={`block w-full border-l-[3px] px-4 py-3 text-left text-[15px] ${on ? "lg:border-accent lg:bg-wash" : ""} border-transparent hover:bg-paper`}>
        <span className="block font-semibold">{fresh && <span className="mr-1.5 rounded bg-accent px-1.5 py-0.5 text-xs font-semibold text-white">New</span>}{n.title}</span>
        <span className="block text-sm text-soft">{n.office || n.agency}{n.state && `, ${n.city ? `${n.city} ` : ""}${n.state}`}</span>
        <span className="mt-1 flex flex-wrap gap-x-4 text-sm">
          <Due due={n.due} kind={n.kind} />
          {!takesOffers(n.kind) && <span>{KINDS[n.kind].name}</span>}
          {n.setAside && n.setAside !== "NONE" && <span>{aside}</span>}
          <FitLabel fit={f} />
          {saved && <span className="text-soft">In your pipeline</span>}
        </span>
        {why && <span className="mt-1 block text-sm text-soft">{why}</span>}
      </button>
    </li>
  );
}

function Searches({ index, profile, current, onRun, onRemove }: { index: Index; profile: Profile; current: string; onRun: (s: Profile["searches"][number], fresh: boolean) => void; onRemove: (id: string) => void }) {
  const fresh = useMemo(() => new Map(profile.searches.map((s) => [s.id, s.seen ? search(index, { ...fromParams(new URLSearchParams(s.query)), since: s.seen }, profile).hits.length : 0])), [index, profile]);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Saved searches" role="group">
      {profile.searches.map((s) => {
        const n = fresh.get(s.id) ?? 0;
        return (
          <span key={s.id} className={`inline-flex items-center rounded-md border text-[15px] ${s.query === current ? "border-accent bg-wash" : "border-line bg-card"}`}>
            <button type="button" className="min-h-9 pl-3" onClick={() => onRun(s, n > 0)}>{s.name}{n > 0 && <>{" "}<strong className="text-accent">{num(n)} new</strong></>}</button>
            <button type="button" className="p-2 text-soft hover:text-ink" aria-label={`Remove the search ${s.name}`} onClick={() => onRemove(s.id)}><Close /></button>
          </span>
        );
      })}
    </div>
  );
}

/** Says why nothing matched, by counting what one change would bring back. */
function Nothing({ q, change, index, profile, running }: { q: Query; change: (p: Partial<Query>) => void; index: Index; profile: Profile; running: () => void }) {
  const ideas = useMemo(() => {
    const tries: Array<[string, Partial<Query>]> = [];
    if (q.since) tries.push(["Include older notices", { since: "" }]);
    if (q.stage === "now") tries.push(["Include work that is coming up", { stage: "all" }]);
    if (q.state) tries.push(["Look in every state", { state: "" }]);
    if (q.setAside) tries.push(["Any set-aside", { setAside: "" }]);
    if (q.naics.length) tries.push(["Any industry", { naics: [] }]);
    if (q.agency) tries.push(["Any agency", { agency: "" }]);
    if (q.work) tries.push(["Any kind of work", { work: "" }]);
    if (q.mine) tries.push(["Show what you can't bid as the prime", { mine: false }]);
    const words = q.text.trim().split(/\s+/);
    if (words.length > 1) for (const w of [...words].sort((a, b) => b.length - a.length).slice(0, 2)) tries.push([`Search for just "${w.replace(/"/g, "")}"`, { text: w.replace(/"/g, "") }]);
    return tries.map(([name, patch]) => ({ name, patch, n: search(index, { ...q, ...patch }, profile).hits.length })).filter((t) => t.n > 0).sort((a, b) => a.n - b.n).slice(0, 4);
  }, [q, index, profile]);
  return (
    <div className="panel mt-3 p-5">
      <p className="font-semibold">Nothing open matches all of that.</p>
      {ideas.length > 0 ? <ul className="mt-2 grid justify-items-start gap-1">{ideas.map((i) => <li key={i.name}><button type="button" className="link-btn text-[15px]" onClick={() => change(i.patch)}>{i.name}</button> <span className="text-sm text-soft">{num(i.n)}</span></li>)}</ul>
        : <p className="mt-1 text-[15px] text-soft">Try a different word for the work. <button type="button" className="link-btn" onClick={() => change(EMPTY_QUERY)}>Start over</button></p>}
      {q.text.trim().length > 2 && <p className="mt-2 text-[15px]">Or <button type="button" className="link-btn" onClick={running}>look for contracts that will be bid again</button></p>}
    </div>
  );
}
