import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page } from "@/components/page";
import { Workspace } from "@/components/workspace/workspace";
import { ptwReady } from "@/lib/addons/ptw/connection";
import { aiReady } from "@/lib/ai/ask";
import { readBid, readHistory } from "@/lib/server/bids";
import { listPartners, opportunityOf } from "@/lib/server/capture";
import { listRates } from "@/lib/server/rates";
import { requireMember, UserError } from "@/lib/server/session";

export const metadata: Metadata = { title: "Bid" };

export default async function BidPage({ params }: { params: Promise<{ id: string }> }) {
  const [member, { id }] = [await requireMember(), await params];
  try {
    const [bid, history, sets, from, partners] = await Promise.all([readBid(member, id), readHistory(member, id), listRates(member), opportunityOf(member, id), listPartners(member)]);
    return <Page member={member} wide><Workspace key={id} initial={bid.doc} saved={{ id, rev: bid.rev, status: bid.status, history, owner: member.role === "owner" }} sets={sets} ai={aiReady()} ptw={ptwReady()} from={from} partners={partners} /></Page>;
  } catch (e) {
    if (e instanceof UserError && e.status === 404) notFound();
    throw e;
  }
}
