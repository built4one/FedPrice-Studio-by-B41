import { newCost, newId, spreadAmount } from "../engine/new-bid";
import type { Bid, CostLine } from "../engine/types";
import { shortDate, usd } from "../format";
import { today } from "./plan";
import { dueAt } from "./notices";
import { QuoteRow, type Opportunity, type Partner } from "./types";

const DAY = 86_400_000;
/** What the order costs you: units and one-time extras. */
export const landed = (q: Pick<QuoteRow, "quantity" | "unitPrice" | "extra">) => Math.round((q.quantity * q.unitPrice + q.extra) * 100) / 100;

/** A new request, due back with time left to price it. */
export function newQuote(o: Opportunity, partner: { id: string; doc: Partner } | null = null, now = Date.now()): QuoteRow {
  const due = dueAt(o.facts.due);
  const back = due === null ? 7 : Math.max(1, Math.min(10, Math.round(((due - now) / DAY) * 0.55)));
  return QuoteRow.parse({ id: newId("q"), partnerId: partner?.id ?? null, company: partner?.doc.company ?? "", email: partner?.doc.email ?? "", dueBack: new Date(Date.parse(`${today(now)}T12:00:00Z`) + back * DAY).toISOString().slice(0, 10), askedOn: null });
}

export interface Request {
  subject: string;
  body: string;
}
/**
 * The request as an email. It never holds your price, your budget or what other suppliers said. The solicitation number is
 * left out unless asked for, because a supplier who has it can quote your competitors on the same buy.
 */
export function requestFor(q: QuoteRow, o: Opportunity, me: { name: string; company: string }, nameIt: boolean): Request {
  const f = o.facts;
  const sub = q.kind === "subcontract";
  const what = q.what.trim() || (sub ? "[Describe the work you need them to do]" : "[Describe the item: part number, make, specs]");
  const where = [f.city, f.state].filter(Boolean).join(", ");
  const lines = [
    `Hello${q.company ? ` ${q.company}` : ""},`,
    "",
    `${me.company || "[Your company]"} is preparing an offer for a federal ${sub ? "contract" : "customer"}${nameIt && f.number ? ` (${f.agency}, solicitation ${f.number})` : ""}. Could you send us a written quote by ${q.dueBack ? shortDate(q.dueBack) : "[date]"}?`,
    "",
    sub ? "The work:" : `What we need${q.quantity > 0 ? ` (quantity ${q.quantity.toLocaleString("en-US")}${q.unit ? ` ${q.unit}` : ""})` : ""}:`,
    what,
    "",
    "Please include:",
    ...(sub
      ? ["- Your price, by hour or as a fixed amount, for each year", "- Who will do the work and when they can start", "- Your small business status and any certifications", "- Anything you assumed or left out"]
      : ["- Price per unit, and shipping to the delivery place as its own line", "- How many days after the order you can deliver", "- The country each item is made in, in writing", "- Whether you are the maker or an authorized seller", "- Any minimum order"]),
    "- How long the price is good for. We need at least 90 days",
    ...(where && !sub ? ["", `Delivery is to ${where}.`] : where ? ["", `The work is in ${where}.`] : []),
    "",
    "This is a request for a price, not an order.",
    "",
    "Thank you,",
    me.name || "[Your name]",
    ...(me.company ? [me.company] : []),
  ];
  return { subject: `Quote request: ${(q.what.trim().split("\n")[0] || (sub ? "subcontract work" : "items for a federal order")).slice(0, 80)}`, body: lines.join("\n") };
}
/** Opens the person's own email program with the message written. Nothing is sent from here. */
export const mailto = (to: string, r: Request) => `mailto:${encodeURIComponent(to.trim()).replace(/%40/g, "@")}?subject=${encodeURIComponent(r.subject)}&body=${encodeURIComponent(r.body.replace(/\n/g, "\r\n"))}`;

/** Does this partner share the status the set-aside asks for? Their share then counts toward the work you have to keep. */
export function sharesStatus(p: Partner | null, setAside: Bid["basics"]["setAside"]): boolean {
  if (!p || p.small === "no") return false;
  if (setAside === "small") return p.small === "yes";
  if (setAside === "wosb") return p.statuses.includes("wosb") || p.statuses.includes("edwosb");
  return setAside !== "none" && p.statuses.includes(setAside);
}

/** What to sort out before relying on a quote. */
export function quoteWarnings(q: QuoteRow, o: Opportunity, now = Date.now()): string[] {
  const out: string[] = [];
  if (q.status === "asked" || q.status === "declined") return out;
  if (landed(q) <= 0) out.push("No price yet");
  const due = dueAt(o.facts.due);
  if (!q.validUntil) out.push("Ask how long the price is good for");
  else if (q.validUntil < today(now)) out.push("This quote has expired");
  else if (due !== null && Date.parse(`${q.validUntil}T12:00:00Z`) < due + 60 * DAY) out.push("It may run out before the award. Ask for more time");
  if (q.kind === "material" || q.kind === "equipment") {
    if (!q.origin.trim()) out.push("Get the country it's made in, in writing");
    if (q.leadDays === null) out.push("Ask how many days delivery takes");
  }
  return out;
}

/** The quote as a cost in the bid, with where it came from written beside the number. */
export function costFrom(bid: Bid, q: QuoteRow, partner: Partner | null): CostLine {
  const amount = landed(q);
  const first = bid.periods[0];
  const money = (n: number) => usd(n, 2);
  const how = q.quantity !== 1 || q.extra ? ` ${q.quantity.toLocaleString("en-US")}${q.unit ? ` ${q.unit}` : ""} at ${money(q.unitPrice)}${q.extra ? `, plus ${money(q.extra)} for shipping and extras` : ""}.` : "";
  return newCost(bid, q.kind, (q.what.trim().split("\n")[0] || q.company || "Quoted item").slice(0, 200), {
    company: q.company, quoteId: q.id, escalate: false,
    amounts: q.every === "year" ? spreadAmount(bid, amount) : Object.fromEntries(bid.periods.map((p) => [p.id, p.id === first.id ? amount : 0])),
    similarlySituated: q.kind === "subcontract" && sharesStatus(partner, bid.basics.setAside),
    basis: `Written quote from ${q.company || "the supplier"}${q.validUntil ? `, good until ${shortDate(q.validUntil)}` : ""}.${how}${q.origin ? ` Made in ${q.origin}.` : ""}${q.leadDays !== null ? ` Delivery in ${q.leadDays} days.` : ""}`,
  });
}
