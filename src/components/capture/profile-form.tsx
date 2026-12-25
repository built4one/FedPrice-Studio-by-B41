"use client";
import { useMemo, useState } from "react";
import { industriesFor, type Index } from "@/lib/capture/search";
import { Status, STATUS_LABELS, type Profile } from "@/lib/capture/types";
import { STATE_CODES } from "@/lib/reader/scan";
import { findIndustries, industry, sizeLimit } from "@/lib/reference/naics";
import { Choice, Dialog, NumberField, Problem, Tick } from "../fields";
import { Close } from "../icons";

function Chip({ children, onRemove, name }: { children: React.ReactNode; onRemove: () => void; name: string }) {
  return <li className="inline-flex items-center gap-1 rounded-md bg-wash py-0.5 pl-2.5 text-[15px]">{children}<button type="button" className="p-1.5 text-soft hover:text-ink" aria-label={`Remove ${name}`} onClick={onRemove}><Close /></button></li>;
}

/** What the search needs to know about a company, in about a minute. */
export function ProfileForm({ open, onClose, profile, index, onSave }: { open: boolean; onClose: () => void; profile: Profile; index: Index | null; onSave: (p: Profile) => Promise<void> }) {
  return <Dialog open={open} onClose={onClose} title="About your company" wide><Form profile={profile} index={index} onSave={onSave} onClose={onClose} /></Dialog>;
}

function Form({ profile, index, onSave, onClose }: { profile: Profile; index: Index | null; onSave: (p: Profile) => Promise<void>; onClose: () => void }) {
  const [p, setP] = useState(profile);
  const [look, setLook] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Profile>) => setP((x) => ({ ...x, ...patch }));
  const used = useMemo(() => (index && p.words.trim().length > 2 ? industriesFor(index, p.words) : []), [index, p.words]);
  const typed = useMemo(() => findIndustries(look), [look]);
  const addCode = (c: string) => { set({ naics: [...new Set([...p.naics, c])].slice(0, 40) }); setLook(""); };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(p);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <form className="mt-1 grid gap-6" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <p className="text-soft">FedPrice uses this to mark what you can bid on. Skip anything you aren&apos;t sure of.</p>
      <div>
        <label className="label">What do you do?<input className="field" autoFocus maxLength={300} value={p.words} onChange={(e) => set({ words: e.target.value })} placeholder="help desk, janitorial, HVAC repair" /></label>
        {used.length > 0 && (
          <div className="mt-3">
            <p className="text-sm text-soft">Industry codes agencies are using for that right now. Add the ones that fit you.</p>
            <ul className="mt-1.5 flex flex-wrap gap-2">
              {used.map(({ code, count }) => <li key={code}><button type="button" className="btn btn-plain btn-small !h-auto !min-h-9 !py-1 text-left !whitespace-normal" disabled={p.naics.includes(code)} onClick={() => addCode(code)}>{p.naics.includes(code) ? "Added: " : "+ "}{code} {industry(code)?.name ?? ""} <span className="font-normal text-soft">{count} open</span></button></li>)}
            </ul>
          </div>
        )}
      </div>
      <div>
        <label className="label">Your industry codes (NAICS)<input className="field" value={look} maxLength={60} onChange={(e) => setLook(e.target.value)} placeholder="Type a number or a word" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (typed[0]) addCode(typed[0].code); } }} /></label>
        {typed.length > 0 && <ul className="mt-1 divide-y divide-line rounded-lg border border-line">{typed.map((i) => <li key={i.code}><button type="button" className="flex w-full justify-between gap-4 px-3 py-2 text-left text-[15px] hover:bg-wash" onClick={() => addCode(i.code)}><span>{i.code} {i.name}</span><span className="flex-none text-sm text-soft">small is under {sizeLimit(i)}</span></button></li>)}</ul>}
        {p.naics.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{p.naics.map((c) => <Chip key={c} name={c} onRemove={() => set({ naics: p.naics.filter((x) => x !== c) })}>{c} {industry(c)?.name ?? ""}</Chip>)}</ul>}
      </div>
      <div className="grid gap-4">
        <Choice label="Is your company a small business?" value={p.small} onChange={(small) => set({ small })} options={[{ value: "yes", name: "Yes" }, { value: "no", name: "No" }, { value: "unsure", name: "Not sure" }]} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Yearly sales, five-year average<NumberField kind="usd" digits={0} label="Yearly sales, five-year average" blank="Leave blank if you aren't sure" value={p.receipts ?? 0} max={1e12} onChange={(v) => set({ receipts: v || null })} /></label>
          <label className="label">People on payroll<NumberField label="People on payroll" blank="Leave blank if you aren't sure" value={p.employees ?? 0} max={5_000_000} onChange={(v) => set({ employees: Math.round(v) || null })} /></label>
        </div>
        <p className="-mt-2 text-sm text-soft">The size limit is different in each industry. With these two numbers, FedPrice checks the right one for every notice.</p>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Which of these are you certified as?</legend>
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{Status.options.map((s) => <Tick key={s} checked={p.statuses.includes(s)} onChange={(on) => set({ statuses: on ? [...p.statuses, s] : p.statuses.filter((x) => x !== s) })}>{STATUS_LABELS[s]}</Tick>)}</div>
      </fieldset>
      <div>
        <label className="label max-w-xs">Where do you work?<select className="field" value="" onChange={(e) => e.target.value && set({ states: [...new Set([...p.states, e.target.value])] })}><option value="">{p.states.length ? "Add another state" : "Anywhere. Pick a state to narrow it"}</option>{STATE_CODES.filter((s) => !p.states.includes(s)).map((s) => <option key={s}>{s}</option>)}</select></label>
        {p.states.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{p.states.map((s) => <Chip key={s} name={s} onRemove={() => set({ states: p.states.filter((x) => x !== s) })}>{s}</Chip>)}</ul>}
      </div>
      {error && <Problem>{error}</Problem>}
      <div className="flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={onClose}>Cancel</button><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button></div>
    </form>
  );
}
