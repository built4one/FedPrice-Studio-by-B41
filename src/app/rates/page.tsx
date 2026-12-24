import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/page";
import { pct, shortDate } from "@/lib/format";
import { listRates } from "@/lib/server/rates";
import { requireMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Rates" };

export default async function Rates() {
  const member = await requireMember();
  const sets = await listRates(member);
  return (
    <Page member={member}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl">Your rates</h1>{sets.length > 0 && <Link className="btn" href="/rates/new">New rates</Link>}</div>
      {sets.length === 0 ? (
        <div className="panel mt-5 p-6">
          <h2 className="text-lg">Work out your rates once, use them on every bid</h2>
          <p className="mt-1 max-w-2xl text-soft">Indirect rates cover what it costs to employ people and run the company. You can start from a profit and loss report, a few questions, or rates you already have.</p>
          <Link className="btn mt-4" href="/rates/new">Work out my rates</Link>
        </div>
      ) : (
        <ul className="panel mt-5 divide-y divide-line">
          {sets.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3">
              <div className="min-w-48 flex-1"><Link href={`/rates/${s.id}`} className="font-semibold">{s.name}</Link><p className="text-sm text-soft">{s.data.rates.origin === "approved" ? "Approved by the Government" : "Your estimate"}, changed {shortDate(s.updatedAt)}</p></div>
              <p className="num text-[15px]">Fringe {pct(s.data.rates.fringe)}, overhead {pct(s.data.rates.overheadCompany)}, G&amp;A {pct(s.data.rates.ga)}</p>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
