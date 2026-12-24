"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bid } from "@/lib/engine/types";
import { shortDate, usd } from "@/lib/format";
import type { BidRow } from "@/lib/server/bids";
import { STATUS_NAMES } from "@/lib/status";
import { DEMO_KEY } from "./demo";
import { Choice, Dialog, Problem } from "./fields";
import { api } from "./workspace/store";

const daysTo = (due: string) => Math.ceil((Date.parse(`${due}T23:59:59`) - Date.now()) / 86_400_000);

export function BidList({ bids, hasRates }: { bids: BidRow[]; hasRates: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"firm" | "rough">("firm");
  const [remove, setRemove] = useState<BidRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState<Bid | null>(null);
  useEffect(() => {
    try {
      const d = Bid.safeParse(JSON.parse(localStorage.getItem(DEMO_KEY) ?? "null"));
      if (d.success) setDemo(d.data);
    } catch {
      // No saved demo to offer.
    }
  }, []);
  const create = async (body: object, after?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>("/api/bids", "POST", body);
      after?.();
      router.push(`/bids/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const forget = () => {
    localStorage.removeItem(DEMO_KEY);
    setDemo(null);
  };
  const doRemove = async () => {
    setBusy(true);
    try {
      await api(`/api/bids/${remove!.id}`, "DELETE");
      setRemove(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl">Bids</h1><button type="button" className="btn" onClick={() => setOpen(true)}>New bid</button></div>
      {error && !open && !remove && <div className="mt-4"><Problem>{error}</Problem></div>}
      {demo && (
        <div className="panel mt-5 flex flex-wrap items-center gap-3 p-4">
          <p className="min-w-60 flex-1 text-[15px]">You changed the sample bid before you signed in. Keep it here?</p>
          <button type="button" className="btn btn-plain btn-small" disabled={busy} onClick={() => create({ doc: demo }, forget)}>Keep it</button>
          <button type="button" className="link-btn text-[15px]" onClick={forget}>No thanks</button>
        </div>
      )}
      {!hasRates && (
        <div className="panel mt-5 flex flex-wrap items-center gap-3 p-4">
          <p className="min-w-60 flex-1 text-[15px]"><strong>Work out your rates first if you can.</strong> New bids use placeholders until you do.</p>
          <Link className="btn btn-plain btn-small" href="/rates/new">Work out my rates</Link>
        </div>
      )}
      {bids.length === 0 ? (
        <div className="panel mt-5 p-6">
          <h2 className="text-lg">Price your first bid</h2>
          <p className="mt-1 max-w-2xl text-soft">Start with a solicitation, or open the sample to see a finished bid.</p>
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn" onClick={() => setOpen(true)}>New bid</button><button type="button" className="btn btn-plain" disabled={busy} onClick={() => create({ sample: true })}>Open the sample</button></div>
        </div>
      ) : (
        <div className="panel mt-5 overflow-x-auto">
          <table className="rows w-full text-[15px]">
            <thead className="border-b border-line"><tr><th scope="col" className="th">Bid</th><th scope="col" className="th !text-left">Status</th><th scope="col" className="th !text-left">Due</th><th scope="col" className="th">Price</th><th scope="col" className="th"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="md:divide-y md:divide-line">
              {bids.map((b) => {
                const days = b.dueDate ? daysTo(b.dueDate) : null;
                const soon = days !== null && days >= 0 && days <= 7 && (b.status === "draft" || b.status === "approved");
                return (
                  <tr key={b.id}>
                    <td className="td py-3 md:pl-4"><Link href={`/bids/${b.id}`} className="font-semibold">{b.title}</Link><p className="text-[13px] text-soft">Changed {shortDate(b.updatedAt)}{b.updatedBy && ` by ${b.updatedBy}`}</p></td>
                    <td className="td py-3" data-label="Status">{STATUS_NAMES[b.status]}</td>
                    <td className="td py-3" data-label="Due"><span className={soon ? "font-semibold text-warn" : ""}>{b.dueDate ? shortDate(b.dueDate) : "Not set"}{soon && `, ${days === 0 ? "today" : days === 1 ? "tomorrow" : `${days} days`}`}</span></td>
                    <td className="td num py-3 text-right" data-label="Price">{usd(b.total)}</td>
                    <td className="td py-3 md:pr-4 md:text-right"><span className="flex gap-4 md:justify-end"><button type="button" className="link-btn text-sm" disabled={busy} onClick={() => create({ copy: b.id })}>Copy<span className="sr-only"> {b.title}</span></button><button type="button" className="link-btn text-sm !text-bad" onClick={() => setRemove(b)}>Delete<span className="sr-only"> {b.title}</span></button></span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="New bid">
        <form className="mt-4 grid gap-4" onSubmit={(e) => { e.preventDefault(); void create({ title, kind }); }}>
          <label className="label">What is it for?<input className="field" autoFocus maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Leave blank to take it from the solicitation" /></label>
          <Choice label="What are you sending?" value={kind} onChange={setKind} options={[{ value: "firm", name: "A firm price" }, { value: "rough", name: "A rough estimate (ROM)" }]} />
          {error && <Problem>{error}</Problem>}
          <div className="flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={() => setOpen(false)}>Cancel</button><button className="btn" disabled={busy}>{busy ? "Creating…" : "Create bid"}</button></div>
        </form>
      </Dialog>
      <Dialog open={remove !== null} onClose={() => setRemove(null)} title={`Delete ${remove?.title ?? ""}?`}>
        <p className="mt-2">It disappears for everyone in your workspace, with its versions.</p>
        {error && <div className="mt-3"><Problem>{error}</Problem></div>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={() => setRemove(null)}>Keep</button><button type="button" className="btn !bg-bad" disabled={busy} onClick={doRemove}>Delete bid</button></div>
      </Dialog>
    </>
  );
}
