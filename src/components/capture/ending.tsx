"use client";
import Link from "next/link";
import { useState } from "react";
import { awardUrl, type Award } from "@/lib/capture/awards";
import { fromAward } from "@/lib/capture/start";
import { shortDate, usd } from "@/lib/format";
import { STATE_CODES } from "@/lib/reader/scan";
import type { Ending as Page } from "@/lib/server/awards";
import { industry } from "@/lib/reference/naics";
import { Problem } from "../fields";
import { api } from "../workspace/store";
import type { Capture } from "./data";

const PAGE = 25;

/** Running contracts that end around a date. The work is usually bid again, and the time to meet the office is before that. `about` is what someone just searched for among the open notices. */
export function Ending({ capture, about = "" }: { capture: Capture; about?: string }) {
  const [words, setWords] = useState(about);
  const [max, setMax] = useState(PAGE);
  const [naics, setNaics] = useState<string | null>(null);
  const [state, setState] = useState("");
  const [around, setAround] = useState("9");
  const [min, setMin] = useState("100000");
  const [page, setPage] = useState<Page | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const codes = naics ?? capture.profile.naics.slice(0, 8).join(", ");
  const list = codes.split(/[\s,]+/).filter(Boolean);
  const bad = list.find((c) => !/^\d{2,6}$/.test(c));
  const look = async (at?: number) => {
    if (bad) return setError(`${bad} isn't an industry code. Codes are 2 to 6 digits, such as 541512.`);
    if (!list.length && words.trim().length < 3) return setError("Add an industry code, or a word from the work.");
    setBusy(true);
    setError(null);
    try {
      const next = await api<Page>(`/api/awards?${new URLSearchParams({ naics: list.join(","), q: words.trim(), state, min, around, ...(at ? { page: String(at) } : {}) })}`);
      setPage(next);
      setMax(PAGE);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const track = async (a: Award) => {
    setSaving(a.id);
    try {
      await capture.add(fromAward(a));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(null);
    }
  };
  return (
    <div className="mt-5">
      <p className="max-w-3xl">Most contracts that end are bid again. Find the ones in your line of work now, meet the office before the solicitation is written, and you won&apos;t be bidding cold.</p>
      <form className="panel mt-4 grid items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_2fr_1fr_1.4fr_1.4fr_auto]" onSubmit={(e) => { e.preventDefault(); void look(); }}>
        <label className="label">Industry codes<input className="field" value={codes} maxLength={80} placeholder="541512, 541513" onChange={(e) => setNaics(e.target.value)} /></label>
        <label className="label">Words in the contract<input className="field" value={words} maxLength={80} placeholder="Optional" onChange={(e) => setWords(e.target.value)} /></label>
        <label className="label">State<select className="field" value={state} onChange={(e) => setState(e.target.value)}><option value="">Any</option>{STATE_CODES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="label">Ends in about<select className="field" value={around} onChange={(e) => setAround(e.target.value)}>{["3", "6", "9", "12", "18", "24"].map((m) => <option key={m} value={m}>{m} months</option>)}</select></label>
        <label className="label">At least<select className="field" value={min} onChange={(e) => setMin(e.target.value)}>{[["0", "Any size"], ["100000", "$100,000"], ["500000", "$500,000"], ["1000000", "$1 million"], ["5000000", "$5 million"], ["25000000", "$25 million"]].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <button className="btn" disabled={busy}>{busy ? "Looking…" : "Look"}</button>
      </form>
      {error && <div className="mt-3"><Problem>{error}</Problem></div>}
      {page && (page.awards.length === 0 ? <p className="panel mt-4 p-5">No running contracts match. Try fewer words, a smaller size, or a shorter industry code such as {list[0]?.slice(0, 4) || "5415"}.</p> : (
        <div className={busy ? "opacity-50" : ""}>
          <div className="panel mt-4 overflow-x-auto">
            <table className="rows w-full text-[15px]">
              <thead className="border-b border-line"><tr><th scope="col" className="th">Work</th><th scope="col" className="th !text-left">Who has it</th><th scope="col" className="th !text-left">Ends</th><th scope="col" className="th">Awarded so far</th><th scope="col" className="th"><span className="sr-only">Track</span></th></tr></thead>
              <tbody className="md:divide-y md:divide-line">
                {page.awards.slice(0, max).map((a) => {
                  const have = capture.opportunities.find((o) => o.doc.holder?.awardId === a.id);
                  return (
                    <tr key={a.id}>
                      <td className="td py-3 md:max-w-md md:pl-4"><p className="line-clamp-3">{a.about || "No description"}</p><p className="text-[13px] text-soft">{a.office || a.agency}{a.state && `, ${a.state}`}. {a.naics} {industry(a.naics)?.name ?? a.naicsName}</p></td>
                      <td className="td py-3" data-label="Who has it"><span>{a.company}</span></td>
                      <td className="td py-3 md:whitespace-nowrap" data-label="Ends">{shortDate(a.end)}</td>
                      <td className="td num py-3 text-right" data-label="Awarded so far">{usd(a.amount)}</td>
                      <td className="td py-3 md:pr-4 md:text-right"><span className="flex gap-4 md:flex-col md:items-end md:gap-1">{have ? <Link className="text-sm font-semibold" href={`/pipeline/${have.id}`}>In your pipeline</Link> : <button type="button" className="btn btn-plain btn-small" disabled={saving !== null} onClick={() => track(a)}>{saving === a.id ? "Saving…" : "Track this"}<span className="sr-only"> contract with {a.company}</span></button>}<a className="text-sm whitespace-nowrap" href={awardUrl(a.id)} target="_blank" rel="noreferrer">Record</a></span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {page.awards.length > max && <button type="button" className="btn btn-plain mt-3 w-full" onClick={() => setMax(max + PAGE)}>Show more</button>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {page.earlier && <button type="button" className="btn btn-plain btn-small" disabled={busy} onClick={() => look(page.page - 1)}>Ending earlier</button>}
            {page.later && <button type="button" className="btn btn-plain btn-small" disabled={busy} onClick={() => look(page.page + 1)}>Ending later</button>}
          </div>
          <p className="mt-3 text-sm text-soft">From USAspending.gov. The end date is the current one, so an unused option can push it later. Defense records show up about 90 days after the fact.</p>
        </div>
      ))}
    </div>
  );
}
