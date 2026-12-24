import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeleteRates } from "@/components/delete-rates";
import { Page } from "@/components/page";
import { RateBuilder } from "@/components/rate-builder";
import { readRates } from "@/lib/server/rates";
import { requireMember, UserError } from "@/lib/server/session";

export const metadata: Metadata = { title: "Rates" };

export default async function EditRates({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const [member, { id }, { saved }] = [await requireMember(), await params, await searchParams];
  const set = await readRates(member, id).catch((e: unknown) => {
    if (e instanceof UserError && e.status === 404) notFound();
    throw e;
  });
  return (
    <Page member={member}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl">{set.name}</h1><DeleteRates id={id} name={set.name} /></div>
      {saved && <p role="status" className="mt-3 rounded-lg bg-wash px-3 py-2 text-[15px]">Saved. New bids start with these rates. In a bid you already have, pick them in the Rates and profit step.</p>}
      <RateBuilder saved={set} demo={false} />
    </Page>
  );
}
