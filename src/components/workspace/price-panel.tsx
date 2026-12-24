"use client";
import type { Amounts } from "@/lib/engine/types";
import type { Check, StepId } from "@/lib/checks/run";
import { count, pct, signedUsd, usd } from "@/lib/format";
import { Alert, Check as Good, Stop } from "../icons";
import type { BidStore } from "./store";

export const STACK: Array<{ name: string; color: string; of: (a: Amounts) => number }> = [
  { name: "Pay", color: "var(--color-stack-pay)", of: (a) => a.pay },
  { name: "Fringe", color: "var(--color-stack-fringe)", of: (a) => a.fringe },
  { name: "Overhead", color: "var(--color-stack-overhead)", of: (a) => a.overhead },
  { name: "Subs, travel, materials", color: "var(--color-stack-costs)", of: (a) => a.subs + a.travel + a.materials + a.other + a.handling },
  { name: "G&A", color: "var(--color-stack-ga)", of: (a) => a.ga },
  { name: "Profit", color: "var(--color-stack-profit)", of: (a) => a.profit },
];

/** Where each dollar of the price goes. The list below the bar carries the names and numbers, so color is never the only cue. */
export function Stack({ amounts, digits = 0 }: { amounts: Amounts; digits?: number }) {
  const parts = STACK.map((s) => ({ ...s, value: s.of(amounts) })).filter((s) => Math.abs(s.value) >= 0.005);
  const total = parts.reduce((t, s) => t + Math.max(0, s.value), 0) || 1;
  return (
    <div>
      <div className="stack flex h-5 gap-0.5 overflow-hidden rounded" aria-hidden>
        {parts.filter((s) => s.value > 0).map((s) => <span key={s.name} title={`${s.name}: ${usd(s.value, digits)}, ${pct(s.value / total)}`} style={{ background: s.color, flexGrow: s.value, flexBasis: 0, minWidth: 2 }} />)}
      </div>
      <table className="mt-3 w-full text-sm">
        <thead className="sr-only"><tr><th>Part of the price</th><th>Amount</th><th>Share</th></tr></thead>
        <tbody>
          {parts.map((s) => (
            <tr key={s.name}>
              <td className="py-0.5"><span className="mr-2 inline-block size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />{s.name}</td>
              <td className="num py-0.5 text-right">{usd(s.value, digits)}</td>
              <td className="num w-14 py-0.5 text-right text-soft">{pct(s.value / total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const levelStyle: Record<Check["level"], { icon: React.ReactNode; color: string; name: string }> = {
  fix: { icon: <Stop />, color: "text-bad", name: "Fix" },
  review: { icon: <Alert />, color: "text-warn", name: "Look at" },
  pass: { icon: <Good />, color: "text-accent", name: "Good" },
};

export function PricePanel({ store, go }: { store: BidStore; go: (step: StepId, lines?: string[]) => void }) {
  const { bid, result: r, checks, before } = store;
  const delta = before === null ? 0 : r.total.price - before;
  const open = checks.filter((c) => c.level !== "pass");
  const rough = bid.basics.kind === "rough";
  return (
    <aside aria-label="Price so far" className="panel p-4">
      <p className="text-sm font-semibold text-soft">{rough ? "Rough estimate" : "Total price"}</p>
      <p className="num text-[2rem] leading-tight font-bold tracking-tight" aria-live="polite">{usd(r.total.price)}</p>
      {rough && <p className="num text-sm text-soft">Likely {usd(r.total.price * (1 - bid.basics.roughSpread))} to {usd(r.total.price * (1 + bid.basics.roughSpread))}</p>}
      <p className={`num min-h-6 text-sm ${Math.abs(delta) < 0.5 ? "text-soft" : "font-semibold"}`}>
        {Math.abs(delta) < 0.5 ? `${count(bid.periods.length, "period")}, ${Math.round(r.total.hours).toLocaleString("en-US")} hours` : `${signedUsd(delta)} from your last change`}
      </p>
      {r.total.price > 0 && (
        <>
          <div className="mt-3"><Stack amounts={r.total} /></div>
          {r.wrap && (
            <p className="mt-3 border-t border-line pt-3 text-sm">
              You bill <strong className="num">{usd(r.wrap, 2)}</strong> for every $1.00 you pay your people.
            </p>
          )}
        </>
      )}
      <div className="mt-3 border-t border-line pt-3">
        {open.length === 0 ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-accent"><Good /> Every check passed</p>
        ) : (
          <>
            <p className="text-sm font-semibold">{[["fix", "to fix"], ["review", "to look at"]].map(([l, w]) => [checks.filter((c) => c.level === l).length, w] as const).filter(([n]) => n > 0).map(([n, w]) => `${n} ${w}`).join(", ")}</p>
            <ul className="mt-2 grid gap-1.5">
              {open.slice(0, 4).map((c) => (
                <li key={c.id}>
                  <button type="button" className="flex w-full gap-2 rounded-md text-left text-sm hover:underline" onClick={() => go(c.step, c.lines)}>
                    <span className={levelStyle[c.level].color}>{levelStyle[c.level].icon}</span>
                    <span><span className="sr-only">{levelStyle[c.level].name}: </span>{c.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            {open.length > 4 && <button type="button" className="link-btn mt-2 text-sm" onClick={() => go("send")}>See all {open.length}</button>}
          </>
        )}
      </div>
    </aside>
  );
}
