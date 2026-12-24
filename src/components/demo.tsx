"use client";
import { useCallback, useEffect, useState } from "react";
import { Bid, IndirectRates } from "@/lib/engine/types";
import { emptyBid } from "@/lib/engine/new-bid";
import { SAMPLE_NUMBER, sampleBid } from "@/lib/sample";
import { Workspace } from "./workspace/workspace";

export const DEMO_KEY = "fedprice-demo";
const RATES_KEY = "fedprice-demo-rates";

function load(): Bid | null {
  try {
    const saved = Bid.safeParse(JSON.parse(localStorage.getItem(DEMO_KEY) ?? "null"));
    const rates = IndirectRates.safeParse(JSON.parse(localStorage.getItem(RATES_KEY) ?? "null"));
    localStorage.removeItem(RATES_KEY);
    if (!saved.success && !rates.success) return null;
    const bid = saved.success ? saved.data : sampleBid();
    if (!rates.success) return bid;
    const next = { ...bid, rates: rates.data };
    localStorage.setItem(DEMO_KEY, JSON.stringify(next));
    return next;
  } catch {
    // Private windows can refuse storage. The demo works without it.
    return null;
  }
}

export function Demo({ ptw, signUp }: { ptw: boolean; signUp: boolean }) {
  const [start, setStart] = useState<{ bid: Bid; n: number }>(() => ({ bid: sampleBid(), n: 0 }));
  useEffect(() => {
    const bid = load();
    if (bid) setStart({ bid, n: 1 });
  }, []);
  const keep = useCallback((b: Bid) => {
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(b));
    } catch {
      // See above.
    }
  }, []);
  // The first render is the untouched sample, which is not worth keeping.
  const onChange = useCallback((b: Bid) => { if (b !== start.bid) keep(b); }, [keep, start.bid]);
  const reset = (blank: boolean) => {
    try {
      localStorage.removeItem(DEMO_KEY);
    } catch {
      // See above.
    }
    window.history.replaceState(null, "", location.pathname);
    setStart((s) => ({ bid: blank ? emptyBid("") : sampleBid(), n: s.n + 1 }));
  };
  return <Workspace key={start.n} initial={start.bid} saved={null} sets={[]} ai={false} ptw={ptw} onChange={onChange} onReset={reset} signUp={signUp} sample={start.bid.basics.solicitation === SAMPLE_NUMBER} />;
}
