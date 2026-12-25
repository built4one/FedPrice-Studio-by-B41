"use client";
import { useState } from "react";
import { awardUrl, type Award, type AwardDetail } from "@/lib/capture/awards";
import type { Fit, Reason } from "@/lib/capture/fit";
import { daysLeft, dueText, takesOffers, type NoticeKind } from "@/lib/capture/notices";
import { shortDate, usd } from "@/lib/format";
import { Alert, Check, Stop } from "../icons";
import { Problem } from "../fields";
import { api } from "../workspace/store";

const LOOK: Record<Reason["level"], { icon: React.ReactNode; color: string; say: string }> = {
  good: { icon: <Check />, color: "text-accent", say: "Good" },
  bad: { icon: <Alert />, color: "text-warn", say: "Against" },
  stop: { icon: <Stop />, color: "text-bad", say: "Stops you" },
  ask: { icon: <span className="grid size-[18px] place-items-center text-[15px] font-bold" aria-hidden>?</span>, color: "text-soft", say: "Not known" },
};
export function Reasons({ list }: { list: Reason[] }) {
  return (
    <ul className="grid gap-1.5 text-[15px]">
      {list.map((r) => <li key={r.text} className="flex gap-2"><span className={`mt-0.5 flex-none ${LOOK[r.level].color}`}>{LOOK[r.level].icon}</span><span><span className="sr-only">{LOOK[r.level].say}: </span>{r.text}</span></li>)}
    </ul>
  );
}

export function FitLabel({ fit }: { fit: Fit }) {
  if (fit.label === "Not rated") return null;
  const color = { "Strong fit": "text-accent", "Possible fit": "text-ink", "Long shot": "text-soft", "You can't bid as the prime": "text-bad" }[fit.label];
  return <span className={`font-semibold ${color}`}>{fit.label}</span>;
}

export const daysText = (d: number) => (d < 0 ? "closed" : d === 0 ? "today" : d === 1 ? "tomorrow" : `${d} days left`);
/** Due date with the time that is left, colored once it gets close. */
export function Due({ due, kind, full }: { due: string; kind: NoticeKind | null; full?: boolean }) {
  const days = daysLeft(due);
  if (days === null) return <span className="text-soft">No due date</span>;
  const soon = days <= 5 && takesOffers(kind);
  return <span className={soon ? "font-semibold text-warn" : ""}>{full ? dueText(due) : shortDate(due.slice(0, 10))}{`, ${daysText(days)}`}</span>;
}

/** Contracts that look like this work, from USAspending.gov. Looked up when asked, because each one is a slow question for their site. */
export function PastAwards({ ask, picked, onPick }: { ask: { title: string; naics: string; agency: string; office: string; state: string }; picked?: string; onPick?: (a: Award) => void }) {
  const [found, setFound] = useState<Award[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState<Record<string, AwardDetail | "loading">>({});
  const look = async () => {
    setBusy(true);
    setError(null);
    try {
      setFound((await api<{ awards: Award[] }>(`/api/awards?${new URLSearchParams(ask)}`)).awards);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const detail = async (id: string) => {
    setMore((m) => ({ ...m, [id]: "loading" }));
    try {
      const d = await api<AwardDetail>(`/api/awards/${encodeURIComponent(id)}`);
      setMore((m) => ({ ...m, [id]: d }));
    } catch (e) {
      setError((e as Error).message);
      setMore(({ [id]: _, ...m }) => m);
    }
  };
  if (!found)
    return (
      <div>
        <button type="button" className="btn btn-plain btn-small" disabled={busy} onClick={look}>{busy ? "Looking in federal award records…" : "Find who did this before"}</button>
        {error && <div className="mt-2"><Problem>{error}</Problem></div>}
      </div>
    );
  if (!found.length) return <p className="text-[15px] text-soft">No past contract looks close enough to this one. It may be new work, or described in different words.</p>;
  return (
    <div>
      <p className="text-sm text-soft">Contracts that read like this one, closest first. Check that one is the same work before you rely on it.</p>
      {error && <div className="mt-2"><Problem>{error}</Problem></div>}
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {found.map((a) => {
          const d = more[a.id];
          return (
            <li key={a.id} className="py-3 text-[15px]">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="font-semibold">{a.company}</span><span className="num font-semibold">{usd(a.amount)}</span></p>
              <p>{a.about}</p>
              <p className="text-sm text-soft">{a.office || a.agency}. {shortDate(a.start)} to {a.end ? shortDate(a.end) : "no end date"}.</p>
              {d && d !== "loading" && (
                <p className="mt-1 text-sm">
                  {[d.offers !== null && `${d.offers} offer${d.offers === 1 ? "" : "s"} received`, d.withOptions !== null && d.withOptions > a.amount && `${usd(d.withOptions)} with every option`, d.lastEnd && d.lastEnd !== a.end && `Could run to ${shortDate(d.lastEnd)}`, sentence(d.pricing), sentence(d.setAside)].filter(Boolean).join(". ")}.
                </p>
              )}
              <p className="mt-1 flex flex-wrap items-baseline gap-x-4 text-sm">
                {onPick && (picked === a.id ? <span className="font-semibold text-accent">Set as the current contract</span> : <button type="button" className="link-btn" onClick={() => onPick(a)}>This is the current contract</button>)}
                {!d && <button type="button" className="link-btn" onClick={() => detail(a.id)}>How many bid, and options</button>}
                {d === "loading" && <span className="text-soft">Looking…</span>}
                <a href={awardUrl(a.id)} target="_blank" rel="noreferrer">Record on USAspending.gov</a>
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** Long text from a notice, cut until someone wants the rest. */
export function LongText({ text, cut = 1400 }: { text: string; cut?: number }) {
  const [all, setAll] = useState(false);
  const long = text.length > cut * 1.2;
  return (
    <div className="text-[15px] break-words">
      <p className="whitespace-pre-line">{all || !long ? text : `${text.slice(0, cut).replace(/\s+\S*$/, "")}…`}</p>
      {long && <button type="button" className="link-btn mt-1" onClick={() => setAll(!all)}>{all ? "Show less" : "Show all of it"}</button>}
    </div>
  );
}
