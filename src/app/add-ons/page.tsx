import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/page";
import { ptwReady } from "@/lib/addons/ptw/connection";

export const metadata: Metadata = { title: "Add-ons" };
export const dynamic = "force-dynamic";

export default function AddOns() {
  const ready = ptwReady();
  return (
    <Page>
      <h1 className="text-2xl">Add-ons</h1>
      <p className="mt-1 max-w-2xl text-soft">FedPrice works out what a bid costs you and gets it ready to send. Add-ons are separate and optional.</p>
      <article className="panel mt-6 grid gap-6 p-5 md:grid-cols-[1fr_300px] md:p-6">
        <div>
          <h2 className="text-xl">Price to Win <span className={`ml-2 rounded px-2 py-0.5 align-middle text-sm font-semibold ${ready ? "bg-wash text-accent" : "bg-paper text-soft"}`}>{ready ? "Connected" : "Not connected"}</span></h2>
          <p className="mt-2 max-w-xl">Your bid tells you what the work costs. Price to Win estimates what the buyer is likely to pay, from past awards for similar work.</p>
          <ul className="mt-3 list-disc pl-5 text-[15px]">
            <li>It appears in the Price step of a bid, under &ldquo;Get to a target&rdquo;.</li>
            <li>It returns a likely range, or says when there isn&apos;t enough evidence for one.</li>
            <li>You see your price against the range, and what it would take to move into it.</li>
          </ul>
          <p className="mt-4 text-[15px]">{ready ? <Link href="/bids">Open a bid to use it</Link> : "Whoever runs this site can connect it. Everything in FedPrice works without it."}</p>
        </div>
        <div className="rounded-lg bg-paper p-4 text-[15px]">
          <p className="font-semibold">What it gets from a bid</p>
          <p className="mt-1">The solicitation, total hours, and the total for travel and materials.</p>
          <p className="mt-3 font-semibold">What it never gets</p>
          <p className="mt-1">Your pay, indirect rates, profit or price.</p>
        </div>
      </article>
    </Page>
  );
}
