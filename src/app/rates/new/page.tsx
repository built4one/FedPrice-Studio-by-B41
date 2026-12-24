import type { Metadata } from "next";
import { Page } from "@/components/page";
import { RateBuilder } from "@/components/rate-builder";
import { requireMember } from "@/lib/server/session";

export const metadata: Metadata = { title: "New rates" };

export default async function NewRates() {
  const member = await requireMember();
  return (
    <Page member={member}>
      <h1 className="text-2xl">Work out your rates</h1>
      <p className="mt-1 max-w-2xl text-soft">Your indirect rates cover what it costs to employ people and run the company. The Government expects you to know them.</p>
      <RateBuilder saved={null} demo={false} />
    </Page>
  );
}
