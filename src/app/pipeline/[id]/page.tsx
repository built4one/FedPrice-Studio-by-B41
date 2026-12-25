import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OpportunityPage } from "@/components/capture/opportunity";
import { Page } from "@/components/page";
import { listPartners, readOpportunity, readProfile } from "@/lib/server/capture";
import { currentMember, UserError } from "@/lib/server/session";

export const metadata: Metadata = { title: "Opportunity" };
export const dynamic = "force-dynamic";

export default async function Opportunity({ params }: { params: Promise<{ id: string }> }) {
  const [member, { id }] = [await currentMember(), await params];
  if (!member) return <Page member={null}><OpportunityPage data={null} id={id} me={null} /></Page>;
  try {
    const [profile, one, partners] = await Promise.all([readProfile(member), readOpportunity(member, id), listPartners(member)]);
    return <Page member={member}><OpportunityPage data={{ profile, opportunities: [one], partners }} id={id} me={{ name: member.name, company: member.workspace }} /></Page>;
  } catch (e) {
    if (e instanceof UserError && e.status === 404) notFound();
    throw e;
  }
}
