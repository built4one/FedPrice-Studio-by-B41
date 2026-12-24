import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Page } from "@/components/page";
import { RateBuilder } from "@/components/rate-builder";
import { currentMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "Rate calculator", description: "Work out your fringe, overhead and G&A rates from a profit and loss report. Costs the Government won't pay for are left out." };
export const dynamic = "force-dynamic";

export default async function RateTool() {
  if (await currentMember()) redirect("/rates/new");
  return (
    <Page member={null}>
      <h1 className="text-3xl">Work out your indirect rates</h1>
      <p className="mt-2 max-w-2xl text-soft">Your fringe, overhead and G&amp;A rates cover what it costs to employ people and run the company. Nothing you enter here leaves your browser.</p>
      <RateBuilder saved={null} demo />
    </Page>
  );
}
