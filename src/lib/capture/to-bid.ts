import { emptyBid } from "../engine/new-bid";
import type { Bid, IndirectRates } from "../engine/types";
import { STATE_CODES } from "../reader/scan";
import { setAsideRule } from "./fit";
import { bidWork, takesOffers, workOf } from "./notices";
import { costFrom } from "./quotes";
import type { Opportunity, Partner } from "./types";

/** A priced bid's starting point: the notice's facts and the quotes someone chose. Nothing is guessed. */
export function bidFrom(o: Opportunity, partners: Array<{ id: string; doc: Partner }>, rates?: IndirectRates): Bid {
  const f = o.facts;
  const bid = emptyBid(f.title, rates);
  const work = bidWork(workOf(f.psc, f.naics));
  const next: Bid = {
    ...bid,
    basics: {
      ...bid.basics,
      // Before the solicitation is out, a number can only be a rough one.
      kind: o.source === "award" || (f.kind !== null && !takesOffers(f.kind)) ? "rough" : "firm",
      title: f.title.slice(0, 300), solicitation: f.number.slice(0, 80), agency: [f.agency, f.office].filter((x, i, a) => x && a.indexOf(x) === i).join(", ").slice(0, 200), dueDate: /^\d{4}-\d{2}-\d{2}/.exec(f.due)?.[0] ?? null,
      naics: f.naics, state: STATE_CODES.includes(f.state) ? f.state : null, setAside: setAsideRule(f.setAside).bid, work, department: /defense|\bwar\b|army|navy|air force|marine corps/i.test(f.agency) ? "defense" : "civilian", competed: !f.sole,
    },
    // Products are usually one delivery, not a base year and four options.
    ...(work === "supplies" ? { periods: [{ id: "p0", name: "Delivery", kind: "base" as const, months: 12 }], clins: [{ id: "c1", number: "0001", title: "Supplies", type: "ffp" as const }] } : {}),
  };
  return withQuotes(next, o, partners);
}

/** Adds chosen quotes the bid doesn't have yet. */
export function withQuotes(bid: Bid, o: Opportunity, partners: Array<{ id: string; doc: Partner }>): Bid {
  const add = newQuotes(bid, o).map((q) => costFrom(bid, q, partners.find((p) => p.id === q.partnerId)?.doc ?? null));
  return add.length ? { ...bid, costs: [...bid.costs, ...add] } : bid;
}
export const newQuotes = (bid: Bid, o: Opportunity) => o.quotes.filter((q) => q.status === "chosen" && !bid.costs.some((c) => c.quoteId === q.id));
