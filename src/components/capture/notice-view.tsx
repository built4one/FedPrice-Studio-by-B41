"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fit, setAsideRule } from "@/lib/capture/fit";
import { KINDS, takesOffers, type NoticeDetail } from "@/lib/capture/notices";
import type { Index, Listed } from "@/lib/capture/search";
import { fromNotice } from "@/lib/capture/start";
import { count, shortDate } from "@/lib/format";
import { industry, sizeLimit } from "@/lib/reference/naics";
import { Problem } from "../fields";
import { api } from "../workspace/store";
import { Due, FitLabel, LongText, PastAwards, Reasons } from "./bits";
import type { Capture } from "./data";

export const readDetail = (n: { id: string; at: number; size: number }) => api<NoticeDetail>(`/api/notices/${n.id}?at=${n.at}-${n.size}`);

export function NoticeView({ n, index, capture, wait }: { n: Listed; index: Index; capture: Capture; /** Shown without being asked for, so hold off the full text until the search settles. */ wait: boolean }) {
  const router = useRouter();
  const [detail, setDetail] = useState<NoticeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "price" | null>(null);
  useEffect(() => {
    let live = true;
    setDetail(null);
    setError(null);
    const t = setTimeout(() => readDetail(n).then((d) => live && setDetail(d), (e: Error) => live && setError(e.message)), wait ? 600 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [n, wait]);
  const saved = capture.opportunities.find((o) => o.doc.facts.noticeId === n.id);
  const f = fit(capture.profile, { ...n, description: detail?.description });
  const i = industry(n.naics);
  const offers = takesOffers(n.kind);
  const act = async (what: "save" | "price") => {
    setBusy(what);
    setError(null);
    try {
      const id = saved?.id ?? (await capture.add(fromNotice(detail ?? (await readDetail(n)))));
      if (what === "price") return router.push(await capture.price(id));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  };
  return (
    <article className="p-5 sm:p-6">
      <h2 className="text-xl">{n.title}</h2>
      <p className="mt-1 text-[15px] text-soft">{[n.office, n.agency].filter((x, k, a) => x && a.indexOf(x) === k).join(", ")}{n.number && `. ${n.number}`}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {saved ? <Link className="btn" href={`/pipeline/${saved.id}`}>Open in your pipeline</Link> : <button type="button" className="btn" disabled={busy !== null} onClick={() => act("save")}>{busy === "save" ? "Saving…" : "Save to pipeline"}</button>}
        {offers && !saved?.bid && <button type="button" className="btn btn-plain" disabled={busy !== null} onClick={() => act("price")}>{busy === "price" ? "Setting it up…" : "Start the price"}</button>}
        {detail?.link && <a className="btn btn-plain" href={detail.link} target="_blank" rel="noreferrer">SAM.gov page and files</a>}
      </div>
      {error && <div className="mt-3"><Problem>{error}</Problem></div>}
      <dl className="mt-5 grid gap-x-8 gap-y-3 text-[15px] sm:grid-cols-2">
        <Fact name={offers ? "Offers due" : "Answer by"}><Due due={n.due} kind={n.kind} full /></Fact>
        <Fact name="Who can bid">{setAsideRule(n.setAside, index.setAsides[n.setAside]).name}</Fact>
        <Fact name="Stage">{KINDS[n.kind].name}. {KINDS[n.kind].plain}</Fact>
        <Fact name="Where">{[n.city, n.state].filter(Boolean).join(", ") || "Not stated"}</Fact>
        <Fact name="Industry">{n.naics ? <>{n.naics}{i && ` ${i.name}. Small is under ${sizeLimit(i)}`}</> : "Not stated"}</Fact>
        <Fact name="Posted">{shortDate(n.posted.slice(0, 10))}{n.updates > 0 && `, after ${count(n.updates, "earlier version")}`}</Fact>
      </dl>
      <section className="mt-6 border-t border-line pt-4">
        <h3 className="flex flex-wrap items-baseline gap-x-3 text-base">Is it for you? <FitLabel fit={f} /></h3>
        <div className="mt-2"><Reasons list={f.reasons} /></div>
        {n.sole && detail?.soleQuote && <blockquote className="mt-2 border-l-[3px] border-line pl-3 text-[15px] text-soft">{detail.soleQuote}</blockquote>}
      </section>
      <section className="mt-6 border-t border-line pt-4">
        <h3 className="mb-2 text-base">What they say</h3>
        {detail ? (detail.description ? <LongText key={n.id} text={detail.description} /> : <p className="text-[15px] text-soft">The notice has no text. The details are in the files on its SAM.gov page.</p>) : <p className="text-[15px] text-soft">{n.preview}{!error && <span className="pulse">…</span>}</p>}
      </section>
      {detail && detail.contacts.length > 0 && (
        <section className="mt-6 border-t border-line pt-4">
          <h3 className="mb-2 text-base">Who to ask</h3>
          <Contacts list={detail.contacts} subject={n.number || n.title} />
        </section>
      )}
      <section className="mt-6 border-t border-line pt-4">
        <h3 className="mb-2 text-base">Who has done this work</h3>
        <PastAwards key={n.id} ask={{ title: n.title, naics: n.naics, agency: n.agency, office: n.office, state: n.state }} />
      </section>
    </article>
  );
}

export function Contacts({ list, subject }: { list: NoticeDetail["contacts"]; subject: string }) {
  return <ul className="grid gap-1.5 text-[15px]">{list.map((c) => <li key={c.email + c.name + c.phone} className="break-words">{c.name || "Contracting office"}{c.email && <>, <a href={`mailto:${c.email}?subject=${encodeURIComponent(subject)}`}>{c.email}</a></>}{c.phone && `, ${c.phone}`}</li>)}</ul>;
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return <div><dt className="text-sm text-soft">{name}</dt><dd>{children}</dd></div>;
}
