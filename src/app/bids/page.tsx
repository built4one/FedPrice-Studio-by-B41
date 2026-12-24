import type { Metadata } from "next";
import { BidList } from "@/components/bid-list";
import { Page } from "@/components/page";
import { listBids } from "@/lib/server/bids";
import { listRates } from "@/lib/server/rates";
import { requireMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Bids" };

export default async function Bids() {
  const member = await requireMember();
  const [bids, rates] = await Promise.all([listBids(member), listRates(member)]);
  return <Page member={member}><BidList bids={bids} hasRates={rates.length > 0} /></Page>;
}
