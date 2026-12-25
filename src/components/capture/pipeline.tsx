"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { changed, followOns, gone } from "@/lib/capture/changes";
import { eligible, setAsideRule } from "@/lib/capture/fit";
import { takesOffers } from "@/lib/capture/notices";
import { byUrgency, isActive, nextStep, stageOf } from "@/lib/capture/plan";
import { typed } from "@/lib/capture/start";
import { STAGE_NAMES, type SavedOpportunity } from "@/lib/capture/types";
import { count, shortDate, usd } from "@/lib/format";
import { Dialog, Problem } from "../fields";
import { Due } from "./bits";
import { clearLocal, moveIn, readLocal, useCapture, useNotices, type Capture, type CaptureData } from "./data";

type Group = "bidding" | "deciding" | "coming" | "submitted" | "done";
const GROUPS: Array<{ id: Group; name: string; about?: string }> = [
  { id: "bidding", name: "Bidding" },
  { id: "deciding", name: "Deciding" },
  { id: "coming", name: "Coming up", about: "Running contracts and early notices. Nothing to price yet." },
  { id: "submitted", name: "Submitted" },
  { id: "done", name: "Finished" },
];
const groupOf = (s: SavedOpportunity): Group => {
  const stage = stageOf(s.doc, s.bid);
  if (stage === "bidding" || stage === "submitted") return stage;
  if (stage === "watching") return takesOffers(s.doc.facts.kind) && s.doc.source !== "award" ? "deciding" : "coming";
  return "done";
};

export function PipelineTabs({ at }: { at: "pipeline" | "partners" }) {
  return <nav aria-label="Pipeline" className="mt-3 flex gap-1 border-b border-line">{([["pipeline", "/pipeline", "Opportunities"], ["partners", "/pipeline/partners", "Suppliers and partners"]] as const).map(([id, href, name]) => <Link key={id} href={href} aria-current={at === id ? "page" : undefined} className={`inline-flex min-h-11 items-center border-b-[3px] px-3 text-[15px] no-underline ${at === id ? "border-accent font-semibold text-ink" : "border-transparent text-soft hover:text-ink"}`}>{name}</Link>)}</nav>;
}

export function Pipeline({ data, signUp }: { data: CaptureData | null; signUp: boolean }) {
  const capture = useCapture(data);
  const [adding, setAdding] = useState(false);
  const all = capture.opportunities;
  const active = useMemo(() => all.filter((s) => isActive(stageOf(s.doc, s.bid))), [all]);
  const { index } = useNotices(active.length > 0);
  const news = useMemo(() => {
    const out = new Map<string, { todo: string; text: string; big: boolean }>();
    if (index) for (const s of active) {
      const u = changed(index, s.doc.facts);
      const next = followOns(index, s.doc, 1)[0];
      if (u) out.set(s.id, { todo: "See what changed on SAM.gov", text: u.changes.map((c) => (c.what === "New version posted" ? c.what : `${c.what}: now ${c.to}`)).join(". "), big: u.changes.some((c) => c.big) });
      else if (gone(index, s.doc.facts)) out.set(s.id, { todo: "Check whether this was cancelled", text: "No longer on SAM.gov. It may be cancelled", big: true });
      else if (next) out.set(s.id, { todo: "See if this is the new solicitation", text: `This may be the new solicitation: ${next.title}`, big: true });
    }
    return out;
  }, [index, active]);
  const ranked = useMemo(() => byUrgency(active), [active]);
  const top = ranked.find((s) => news.get(s.id)?.big) ?? ranked[0];
  const changes = news.size;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">Pipeline</h1><div className="flex gap-2"><button type="button" className="btn btn-plain" onClick={() => setAdding(true)}>Add by hand</button><Link className="btn" href="/find">Find work</Link></div></div>
      <PipelineTabs at="pipeline" />
      {capture.signedIn && <Arrivals capture={capture} />}
      {!capture.ready ? null : all.length === 0 ? (
        <div className="panel mt-6 p-6">
          <h2 className="text-lg">Nothing here yet</h2>
          <p className="mt-1 max-w-2xl text-soft">Find a notice worth a look and save it. FedPrice helps you decide whether to bid, plans the work back from the due date, gathers quotes, and carries it all into the price.</p>
          <div className="mt-4"><Link className="btn" href="/find">Find work</Link></div>
        </div>
      ) : (
        <>
          {top && (() => {
            const n = news.get(top.id);
            const step = nextStep(top);
            const urgent = step.urgent || n?.big;
            return (
              <section className={`mt-6 rounded-xl p-5 ${urgent ? "bg-warn-wash" : "bg-wash"}`} aria-label="Do this next">
                <p className="text-sm font-semibold text-soft">Do this next</p>
                <p className="mt-0.5 text-xl font-semibold">{n?.big ? n.todo : step.text}</p>
                <p className="mt-1 text-[15px]">{top.doc.facts.title}{top.doc.facts.due && <>. <Due due={top.doc.facts.due} kind={top.doc.facts.kind} /></>}</p>
                {n?.big && <p className="mt-1 text-[15px]">{n.text}</p>}
                <Link className="btn mt-3" href={`/pipeline/${top.id}${n?.big ? "" : `#${step.where}`}`}>Open it</Link>
              </section>
            );
          })()}
          {changes > 0 && <p className="mt-4 text-[15px]"><strong>{count(changes, "item")}</strong> changed on SAM.gov since you saved {changes === 1 ? "it" : "them"}. {changes === 1 ? "It is" : "They are"} marked below.</p>}
          {GROUPS.map((g) => {
            const list = all.filter((s) => groupOf(s) === g.id);
            if (!list.length) return null;
            const rows = g.id === "done" || g.id === "submitted" ? list : byUrgency(list);
            const total = list.reduce((t, s) => t + (s.bid?.total ?? 0), 0);
            const table = <Table rows={rows} capture={capture} news={news} group={g.id} />;
            const head = <>{g.name} <span className="font-normal text-soft">{list.length}{total > 0 && `, ${usd(total)} priced`}</span></>;
            return g.id === "done" ? <details key={g.id} className="mt-8"><summary className="text-lg font-semibold">{head}</summary>{table}</details> : <section key={g.id} className="mt-8"><h2 className="text-lg">{head}</h2>{g.about && <p className="text-[15px] text-soft">{g.about}</p>}{table}</section>;
          })}
          {!capture.signedIn && <p className="mt-8 text-[15px] text-soft">This pipeline is saved in this browser only. {signUp && <><Link href="/sign-up">Create an account</Link> to share it with your team and reach it from anywhere.</>}</p>}
        </>
      )}
      <AddByHand open={adding} onClose={() => setAdding(false)} capture={capture} />
    </>
  );
}

function Table({ rows, capture, news, group }: { rows: SavedOpportunity[]; capture: Capture; news: Map<string, { text: string; big: boolean }>; group: Group }) {
  return (
    <div className="panel mt-3 overflow-x-auto">
      <table className="rows w-full text-[15px]">
        <thead className="border-b border-line"><tr><th scope="col" className="th">Opportunity</th><th scope="col" className="th !text-left">{group === "done" ? "Result" : "Next"}</th><th scope="col" className="th !text-left">{group === "coming" ? "Timing" : "Due"}</th><th scope="col" className="th">{group === "coming" ? "Contract now" : "Price"}</th></tr></thead>
        <tbody className="md:divide-y md:divide-line">
          {rows.map((s) => {
            const { facts: f, holder } = s.doc;
            const n = news.get(s.id);
            const step = nextStep(s);
            const stop = isActive(stageOf(s.doc, s.bid)) && s.doc.source !== "award" && eligible(capture.profile, f).level === "stop";
            return (
              <tr key={s.id}>
                <td className="td py-3 md:pl-4">
                  <Link href={`/pipeline/${s.id}`} className="font-semibold">{f.title}</Link>
                  <p className="text-[13px] text-soft">{[f.office || f.agency, s.doc.source === "award" ? holder?.company : f.setAside && f.setAside !== "NONE" && setAsideRule(f.setAside, f.setAsideName).name].filter(Boolean).join(". ")}</p>
                  {stop && <p className="text-[13px] font-semibold text-bad">You can&apos;t bid this as the prime</p>}
                  {n && <p className={`text-[13px] font-semibold ${n.big ? "text-warn" : "text-accent"}`}>{n.text}</p>}
                </td>
                <td className="td py-3 md:w-64" data-label={group === "done" ? "Result" : "Next"}><span className={`text-right md:text-left ${step.urgent ? "font-semibold text-warn" : ""}`}>{group === "done" ? STAGE_NAMES[stageOf(s.doc, s.bid)] : step.text}</span></td>
                <td className="td py-3 md:w-48" data-label={group === "coming" ? "Timing" : "Due"}>{f.due ? <Due due={f.due} kind={f.kind} /> : holder?.end ? <span>Ends {shortDate(holder.end)}</span> : <span className="text-soft">Not set</span>}</td>
                <td className="td num py-3 text-right md:w-36 md:pr-4" data-label={group === "coming" ? "Contract now" : "Price"}>{group === "coming" ? (holder ? usd(holder.amount) : "") : s.bid ? usd(s.bid.total) : <span className="text-soft">Not started</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** What someone saved in this browser before they signed in. */
function Arrivals({ capture }: { capture: Capture }) {
  const [state, setState] = useState<"ask" | "busy" | "gone">("ask");
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => setN(readLocal().opportunities.length), []);
  if (!n || state === "gone") return null;
  return (
    <div className="panel mt-5 flex flex-wrap items-center gap-3 p-4">
      <p className="min-w-60 flex-1 text-[15px]">You saved {count(n, "opportunity", "opportunities")} in this browser before you signed in. Bring {n === 1 ? "it" : "them"} here, with quotes and prices?</p>
      <button type="button" className="btn btn-plain btn-small" disabled={state === "busy"} onClick={async () => {
        setState("busy");
        setError(null);
        try {
          await moveIn(capture);
          location.reload();
        } catch (e) {
          setError((e as Error).message);
          setState("ask");
        }
      }}>{state === "busy" ? "Moving…" : "Bring them in"}</button>
      <button type="button" className="link-btn text-[15px]" onClick={() => { clearLocal(); setState("gone"); }}>No thanks</button>
      {error && <div className="w-full"><Problem>{error}</Problem></div>}
    </div>
  );
}

function AddByHand({ open, onClose, capture }: { open: boolean; onClose: () => void; capture: Capture }) {
  const router = useRouter();
  const [f, setF] = useState({ title: "", number: "", agency: "", due: "" });
  const [error, setError] = useState<string | null>(null);
  const field = (k: keyof typeof f, label: string, max: number, type = "text") => <label className="label">{label}<input className="field" type={type} maxLength={max} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <Dialog open={open} onClose={onClose} title="Add an opportunity">
      <p className="mt-1 text-soft">For work that isn&apos;t on SAM.gov, such as a task order or a request from a prime contractor.</p>
      <form className="mt-4 grid gap-4" onSubmit={async (e) => {
        e.preventDefault();
        if (!f.title.trim()) return setError("Give it a title.");
        try {
          router.push(`/pipeline/${await capture.add(typed(f.title.trim(), f.number.trim(), f.agency.trim(), f.due))}`);
        } catch (x) {
          setError((x as Error).message);
        }
      }}>
        {field("title", "What is it?", 300)}{field("agency", "Agency or customer", 200)}
        <div className="grid gap-4 sm:grid-cols-2">{field("number", "Solicitation number", 80)}{field("due", "Due", 10, "date")}</div>
        {error && <Problem>{error}</Problem>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-plain" onClick={onClose}>Cancel</button><button className="btn">Add</button></div>
      </form>
    </Dialog>
  );
}
