"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Bid } from "@/lib/engine/types";
import type { Partner, Saved, SavedOpportunity } from "@/lib/capture/types";
import { Workspace } from "../workspace/workspace";
import { readLocal, readLocalBid, writeLocalBid } from "./data";

/** A visitor's price for something in their pipeline, kept in this browser. */
export function TryBid({ id, ptw, signUp }: { id: string; ptw: boolean; signUp: boolean }) {
  const [start, setStart] = useState<{ bid: Bid; from: SavedOpportunity; partners: Array<Saved<Partner>> } | "none" | null>(null);
  useEffect(() => {
    const [bid, d] = [readLocalBid(id), readLocal()];
    const from = d.opportunities.find((o) => o.id === id);
    setStart(bid && from ? { bid, from, partners: d.partners } : "none");
  }, [id]);
  const onChange = useCallback((b: Bid) => {
    try {
      writeLocalBid(id, b);
    } catch {
      // Storage is full or refused. The page still works until it closes.
    }
  }, [id]);
  if (start === null) return <p className="pulse py-16 text-center text-soft">Opening…</p>;
  if (start === "none") return <div className="mx-auto max-w-[1100px] px-4 py-12"><h1 className="text-2xl">This price isn&apos;t in this browser</h1><p className="mt-2 text-soft">Without an account, your work stays in the browser where you started it. <Link href="/pipeline">Go to your pipeline</Link></p></div>;
  return <Workspace initial={start.bid} saved={null} sets={[]} ai={false} ptw={ptw} onChange={onChange} signUp={signUp} from={start.from} partners={start.partners} />;
}
