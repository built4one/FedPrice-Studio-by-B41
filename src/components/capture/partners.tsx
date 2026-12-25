"use client";
import { useMemo, useState } from "react";
import { STATUS_LABELS, type Partner, type Saved } from "@/lib/capture/types";
import { count } from "@/lib/format";
import { Dialog, Problem } from "../fields";
import { useCapture, type CaptureData } from "./data";
import { PartnerForm } from "./partner-form";
import { PipelineTabs } from "./pipeline";

export function Partners({ data }: { data: CaptureData | null }) {
  const capture = useCapture(data);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Saved<Partner> | "new" | null>(null);
  const [remove, setRemove] = useState<Saved<Partner> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const quoted = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of capture.opportunities) for (const x of o.doc.quotes) if (x.partnerId) m.set(x.partnerId, (m.get(x.partnerId) ?? 0) + 1);
    return m;
  }, [capture.opportunities]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = capture.partners.filter(({ doc: p }) => words.every((w) => `${p.company} ${p.does} ${p.contact} ${p.statuses.map((s) => STATUS_LABELS[s]).join(" ")} ${p.notes}`.toLowerCase().includes(w))).sort((a, b) => a.doc.company.localeCompare(b.doc.company));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">Pipeline</h1><button type="button" className="btn" onClick={() => setEdit("new")}>Add a partner</button></div>
      <PipelineTabs at="partners" />
      {!capture.ready ? null : capture.partners.length === 0 ? (
        <div className="panel mt-6 p-6"><h2 className="text-lg">Keep the companies you count on here</h2><p className="mt-1 max-w-2xl text-soft">Add suppliers and subcontractors once. Then a quote request takes a few clicks, and their small business status counts in your set-aside checks.</p></div>
      ) : (
        <>
          {capture.partners.length > 6 && <input type="search" className="field mt-5 max-w-md" aria-label="Search partners" placeholder="Search by name, product or status" value={q} onChange={(e) => setQ(e.target.value)} />}
          <ul className="panel mt-5 divide-y divide-line">
            {list.map((p) => (
              <li key={p.id} className="px-4 py-3 text-[15px]">
                <p className="flex flex-wrap items-baseline gap-x-3"><strong>{p.doc.company}</strong><span className="text-sm text-soft">{[p.doc.small === "yes" && "Small", ...p.doc.statuses.map((s) => STATUS_LABELS[s]), quoted.get(p.id) && count(quoted.get(p.id)!, "quote")].filter(Boolean).join(", ")}</span></p>
                {p.doc.does && <p>{p.doc.does}</p>}
                <p className="flex flex-wrap items-baseline gap-x-4 text-sm">{p.doc.contact && <span>{p.doc.contact}</span>}{p.doc.email && <a href={`mailto:${p.doc.email}`}>{p.doc.email}</a>}{p.doc.phone && <a href={`tel:${p.doc.phone.replace(/[^\d+]/g, "")}`}>{p.doc.phone}</a>}<button type="button" className="link-btn" onClick={() => setEdit(p)}>Edit<span className="sr-only"> {p.doc.company}</span></button><button type="button" className="link-btn !text-bad" onClick={() => setRemove(p)}>Remove<span className="sr-only"> {p.doc.company}</span></button></p>
              </li>
            ))}
            {list.length === 0 && <li className="px-4 py-3 text-soft">No partner matches that.</li>}
          </ul>
        </>
      )}
      <PartnerForm open={edit !== null} start={edit === "new" || edit === null ? null : edit.doc} onClose={() => setEdit(null)} onSave={async (p) => { await (edit === "new" ? capture.addPartner(p) : capture.savePartner((edit as Saved<Partner>).id, p)); }} />
      <Dialog open={remove !== null} onClose={() => setRemove(null)} title={`Remove ${remove?.doc.company ?? ""}?`}>
        <p className="mt-2">Quotes you already have from them stay where they are.</p>
        {error && <div className="mt-3"><Problem>{error}</Problem></div>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={() => setRemove(null)}>Keep</button><button type="button" className="btn !bg-bad" onClick={async () => { try { await capture.removePartner(remove!.id); setRemove(null); } catch (e) { setError((e as Error).message); } }}>Remove</button></div>
      </Dialog>
    </>
  );
}
