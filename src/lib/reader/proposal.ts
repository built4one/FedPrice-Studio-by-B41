import { newCost, newId, newLabor, setPeriods, spreadAmount, spreadHours, tripCost } from "../engine/new-bid";
import type { Bid, Clin, Quote } from "../engine/types";
import { clause } from "../reference/clauses";
import { HEALTH_WELFARE } from "../reference/thresholds";
import type { CheckedReading } from "./ai";
import { toRequirement, type Found, type Scan } from "./scan";

export const GROUPS = ["Basics", "Contract periods", "Line items", "Clauses that change your price", "Amendment changes to check", "Pricing instructions", "People", "Travel and purchases"] as const;

/** One thing found in the solicitation. Nothing reaches the bid until a person accepts it. */
export interface Item {
  id: string;
  group: (typeof GROUPS)[number];
  label: string;
  value: string;
  /** What the bid says now, when it says something different. */
  current: string | null;
  note: string;
  source: Quote | null;
  /** True when this is a suggestion worked out from the text, not something the text states. */
  suggested: boolean;
  /** Whether the box starts ticked. */
  accept: boolean;
  apply: (b: Bid) => Bid;
}

export const SET_ASIDES: Record<Bid["basics"]["setAside"], string> = { none: "Open to everyone", small: "Small business", "8a": "8(a)", hubzone: "HUBZone", sdvosb: "Service-disabled veteran-owned", wosb: "Women-owned" };
export const EVALUATIONS: Record<Bid["basics"]["evaluation"], string> = { unknown: "Not stated", lowest_price: "Lowest price that meets the requirements", tradeoff: "Best value tradeoff", price_only: "Price only" };
export const TYPES: Record<Clin["type"], string> = { ffp: "Fixed price", tm: "Time and materials", cost: "Cost plus fee", passthrough: "Paid at cost, no profit" };

export const showDate = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }) : "");
const listPeriods = (ps: Bid["periods"]) => {
  const options = ps.filter((p) => p.kind === "option");
  const base = ps.filter((p) => p.kind === "base").reduce((t, p) => t + p.months, 0);
  const parts = [`${base}-month base`];
  if (options.length) parts.push(`${options.length} ${options.every((o) => o.months === options[0].months) ? `${options[0].months}-month ` : ""}option${options.length === 1 ? "" : "s"}`);
  if (ps.some((p) => p.kind === "extension")) parts.push("six-month extension");
  return parts.join(", ");
};

export function propose(bid: Bid, scan: Scan, ai: CheckedReading | null = null): Item[] {
  const items: Item[] = [];
  const b = bid.basics;
  const basic = <K extends keyof Bid["basics"]>(key: K, label: string, found: Found<Bid["basics"][K]> | null, show: (v: Bid["basics"][K]) => string, blank: boolean) => {
    if (!found) return;
    const same = b[key] === found.value;
    items.push({ id: `basic-${key}`, group: "Basics", label, value: show(found.value), current: blank || same ? null : show(b[key]), note: same ? "Already in your bid" : "", source: found.source, suggested: false, accept: !same && (key !== "title" || blank), apply: (x) => ({ ...x, basics: { ...x.basics, [key]: found.value } }) });
  };
  basic("title", "Title", scan.title, String, !b.title || b.title === "New bid");
  basic("solicitation", "Solicitation number", scan.solicitation, String, !b.solicitation);
  basic("agency", "Buyer", scan.agency, String, !b.agency);
  basic("dueDate", "Offers due", scan.dueDate, showDate, !b.dueDate);
  basic("startDate", "Work starts", scan.startDate, showDate, !b.startDate);
  basic("naics", "NAICS code", scan.naics, String, !b.naics);
  basic("state", "Place of work", scan.state as Found<string | null> | null, (v) => v ?? "", !b.state);
  basic("setAside", "Set-aside", scan.setAside, (v) => SET_ASIDES[v], b.setAside === "none");
  basic("evaluation", "How it is judged", scan.evaluation, (v) => EVALUATIONS[v], b.evaluation === "unknown");

  if (scan.periods) {
    const next = scan.periods.value;
    const same = JSON.stringify(next.map((p) => [p.kind, p.months])) === JSON.stringify(bid.periods.map((p) => [p.kind, p.months]));
    items.push({
      id: "periods", group: "Contract periods", label: "Periods", value: listPeriods(next), current: same ? null : listPeriods(bid.periods), suggested: false, source: scan.periods.source, accept: !same,
      note: same ? "Already in your bid" : next.some((p) => p.kind === "extension") ? "The extension is included because of FAR 52.217-8" : "",
      apply: (x) => (same ? x : setPeriods(x, next)),
    });
  }

  const type = scan.type?.value;
  const typeFor = (t: Clin["type"] | null) => t ?? type ?? "ffp";
  if (scan.clins.length) {
    for (const c of scan.clins) {
      const existing = bid.clins.find((x) => x.number === c.value.number);
      const same = existing?.title === c.value.title;
      items.push({
        id: `clin-${c.value.number}`, group: "Line items", label: `CLIN ${c.value.number}`, value: c.value.type ? `${c.value.title}. ${TYPES[c.value.type]}` : c.value.title, current: existing && !same ? existing.title : null, note: same ? "Already in your bid" : "", source: c.source, suggested: false, accept: !same,
        apply: (x) => {
          const clins = x.clins.some((y) => y.number === c.value.number) ? x.clins.map((y) => (y.number === c.value.number ? { ...y, title: c.value.title, type: c.value.type ?? y.type } : y)) : [...x.clins, { id: newId("c"), number: c.value.number, title: c.value.title, type: typeFor(c.value.type) }];
          return { ...x, clins };
        },
      });
    }
  }
  if (scan.type) {
    const t = scan.type;
    const same = bid.clins.every((c) => c.type === t.value);
    const own = new Set(scan.clins.filter((c) => c.value.type).map((c) => c.value.number));
    items.push({ id: "type", group: "Line items", label: "Contract type", value: TYPES[t.value], current: same ? null : [...new Set(bid.clins.map((c) => TYPES[c.type]))].join(", "), note: same ? "Already in your bid" : "Applies to line items that don't state their own type.", source: t.source, suggested: false, accept: !same && bid.labor.length === 0, apply: (x) => ({ ...x, clins: x.clins.map((c) => (own.has(c.number) ? c : { ...c, type: t.value })) }) });
  }

  for (const hit of scan.clauses) {
    const c = clause(hit.key);
    if (!c) continue;
    const known = bid.clauses.some((x) => x.key === hit.key);
    items.push({ id: `clause-${hit.key}`, group: "Clauses that change your price", label: c.name, value: c.ref, current: null, note: c.meaning, source: hit.source, suggested: false, accept: true, apply: (x) => (known || x.clauses.some((y) => y.key === hit.key) ? x : { ...x, clauses: [...x.clauses, hit] }) });
  }

  scan.changes.forEach((r, i) => {
    if (bid.requirements.some((q) => q.text === r.value)) return;
    items.push({ id: `change-${i}`, group: "Amendment changes to check", label: "", value: r.value, current: null, note: "Added to your checklist, so you can confirm the bid reflects it.", source: r.source, suggested: false, accept: true, apply: (x) => ({ ...x, requirements: [...x.requirements, { ...toRequirement(r, i), id: newId("q") }] }) });
  });

  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 90);
  const known = new Set(bid.requirements.map((q) => key(q.text)));
  const instructions: Array<Found<string>> = [...scan.requirements, ...(ai?.instructions ?? []).map((i) => ({ value: i.text, source: i.source }))];
  instructions.forEach((r, i) => {
    if (known.has(key(r.value)) || instructions.slice(0, i).some((x) => key(x.value) === key(r.value) || (key(x.source.quote).length > 30 && key(x.source.quote) === key(r.source.quote)))) return;
    items.push({ id: `req-${i}`, group: "Pricing instructions", label: "", value: r.value, current: null, note: "", source: r.source, suggested: false, accept: r.source.verified, apply: (x) => ({ ...x, requirements: [...x.requirements, { ...toRequirement(r, i), id: newId("q") }] }) });
  });

  // Hours the Government published beat any estimate.
  const inPeriods = (x: Bid, hours: number[]) => {
    const kinds = x.periods.filter((p) => p.kind !== "extension");
    return Object.fromEntries(x.periods.map((p) => {
      const at = kinds.indexOf(p);
      if (hours.length === 1) return [p.id, Math.round((hours[0] * p.months) / (x.periods[0].months || 12))];
      if (at >= 0) return [p.id, hours[at] ?? 0];
      return [p.id, Math.round(((hours[Math.min(hours.length, kinds.length) - 1] ?? 0) * p.months) / (kinds.at(-1)?.months ?? 12))];
    }));
  };
  scan.hours.forEach((r, i) => {
    const old = bid.labor.find((l) => key(l.title) === key(r.value.title));
    const shown = r.value.hours.map((h) => h.toLocaleString("en-US"));
    const value = shown.every((h) => h === shown[0]) ? `${shown[0]} hours in every period` : `${shown.join(", ")} hours by period`;
    const next = inPeriods(bid, r.value.hours);
    const same = old ? bid.periods.every((p) => old.hours[p.id] === next[p.id]) : false;
    items.push({
      id: `hours-${i}`, group: "People", label: r.value.title, value, current: old && !same ? `${bid.periods.map((p) => (old.hours[p.id] ?? 0).toLocaleString("en-US")).join(", ")} hours` : null, note: same ? "Already in your bid" : r.value.amended ? "Hours as changed by the amendment. Pay starts at a market estimate." : "Hours set by the solicitation. Pay starts at a market estimate.", source: r.source, suggested: false, accept: !same,
      apply: (x) => {
        const hours = inPeriods(x, r.value.hours);
        if (x.labor.some((l) => key(l.title) === key(r.value.title))) return { ...x, labor: x.labor.map((l) => (key(l.title) === key(r.value.title) ? { ...l, hours } : l)) };
        return { ...x, labor: [...x.labor, newLabor(x, r.value.title, { hours, basis: `Hours are set by the solicitation (${r.source.doc}, page ${r.source.page}).` })] };
      },
    });
  });

  scan.staff.forEach((r, i) => {
    const { title, people, fullTime, onSite } = r.value;
    if ([...scan.hours.map((h) => h.value.title), ...(ai?.roles ?? []).map((x) => x.title)].some((t) => key(t) === key(title))) return;
    const exists = bid.labor.some((l) => key(l.title) === key(title));
    const hours = (people ?? 0) * bid.terms.hoursPerYear;
    items.push({
      id: `staff-${i}`, group: "People", label: title, value: people ? `${people} ${people === 1 ? "person" : "people"}, ${hours.toLocaleString("en-US")} hours a year` : "Part time, hours not stated", current: null,
      note: exists ? "Already in your bid" : `The solicitation asks for this position.${people && !fullTime ? " Full time is assumed, so check the hours." : ""} Pay starts at a market estimate.`, source: r.source, suggested: false, accept: !exists,
      apply: (x) => ({ ...x, labor: [...x.labor, newLabor(x, title, { site: onSite ? "government" : "company", hours: spreadHours(x, hours), basis: `The solicitation asks for ${people ? `${people} ${people === 1 ? "person" : "people"} in this position` : "this position part time"} (${r.source.doc}, page ${r.source.page}).` })] }),
    });
  });

  ai?.roles.forEach((r, i) => {
    if (scan.hours.some((h) => key(h.value.title) === key(r.title))) return;
    const hours = r.hoursPerYear ?? (r.people ? r.people * bid.terms.hoursPerYear : null);
    const exists = bid.labor.some((l) => key(l.title) === key(r.title));
    items.push({
      id: `role-${i}`, group: "People", label: r.title, value: hours ? `${Math.round(hours).toLocaleString("en-US")} hours a year${r.people ? ` (${r.people} ${r.people === 1 ? "person" : "people"})` : ""}` : "Hours not stated", current: exists ? "A role with this name is already in your bid" : null, note: r.reason, source: r.source, suggested: !r.stated, accept: r.source.verified && !exists,
      apply: (x) => ({ ...x, labor: [...x.labor, newLabor(x, r.title, { site: r.site, hours: spreadHours(x, hours ?? 0), covered: r.covered ? { occupation: r.title, wage: 0, healthWelfare: HEALTH_WELFARE.standard } : null, basis: r.reason.slice(0, 4000) })] }),
    });
  });
  scan.plugs.forEach((p, i) => {
    const known = bid.costs.some((c) => c.fixedByGovernment && c.kind === p.value.kind);
    items.push({
      id: `plug-${i}`, group: "Travel and purchases", label: p.value.title, value: `$${p.value.amount.toLocaleString("en-US")} ${p.value.baseOnly ? "in the base period" : "in each period"}`, current: known ? "Your bid already has an amount set by the Government" : null, note: "Every offeror uses this amount, so nothing is added to it.", source: p.source, suggested: false, accept: !known,
      apply: (x) => ({ ...x, costs: [...x.costs, newCost(x, p.value.kind, p.value.title, { clinId: (x.clins.find((c) => p.value.kind === "travel" && /travel/i.test(c.title)) ?? x.clins[0]).id, escalate: false, fixedByGovernment: true, amounts: Object.fromEntries(x.periods.map((y) => [y.id, p.value.baseOnly && y.kind !== "base" ? 0 : p.value.amount])), basis: `Amount set by the solicitation (${p.source.doc}, page ${p.source.page}).` })] }),
    });
  });
  ai?.trips.forEach((t, i) => {
    const trip = { city: t.city, state: t.state.toUpperCase(), trips: t.tripsPerYear, people: t.people, nights: t.nights, airfare: 0, ground: 0, lodging: 0, meals: 0, fiscalYear: null };
    items.push({ id: `trip-${i}`, group: "Travel and purchases", label: `Trips to ${t.city}${t.state ? `, ${t.state.toUpperCase()}` : ""}`, value: `${t.tripsPerYear} a year, ${t.people} ${t.people === 1 ? "person" : "people"}, ${t.nights} ${t.nights === 1 ? "night" : "nights"}`, current: null, note: "Add airfare and look up the GSA rates in the Other costs step.", source: t.source, suggested: false, accept: t.source.verified, apply: (x) => ({ ...x, costs: [...x.costs, newCost(x, "travel", `Travel to ${t.city}`, { clinId: (x.clins.find((c) => /travel/i.test(c.title)) ?? x.clins[0]).id, trip, amounts: spreadAmount(x, tripCost(trip)) })] }) });
  });
  ai?.purchases.forEach((p, i) => {
    if (p.fixedByGovernment && scan.plugs.some((x) => x.value.amount === p.amountPerYear)) return;
    items.push({ id: `buy-${i}`, group: "Travel and purchases", label: p.title, value: p.amountPerYear ? `$${p.amountPerYear.toLocaleString("en-US")} a year` : "Amount not stated", current: null, note: p.fixedByGovernment ? "The Government gave this amount to every offeror, so nothing is added to it." : "", source: p.source, suggested: false, accept: p.source.verified, apply: (x) => ({ ...x, costs: [...x.costs, newCost(x, p.kind, p.title, { fixedByGovernment: p.fixedByGovernment, amounts: spreadAmount(x, p.amountPerYear ?? 0) })] }) });
  });
  return items;
}

/** Applies accepted items in order: periods and line items come before the people and costs that depend on them. */
export function applyItems(bid: Bid, items: Item[]): Bid {
  const next = GROUPS.reduce((x, g) => items.filter((i) => i.group === g).reduce((y, i) => i.apply(y), x), bid);
  // Drop the starting line item if the solicitation's own list replaced it and nothing uses it.
  if (!items.some((i) => i.id.startsWith("clin-"))) return next;
  const listed = new Set(items.filter((i) => i.id.startsWith("clin-")).map((i) => i.label.slice(5)));
  const used = new Set([...next.labor, ...next.costs].map((l) => l.clinId));
  const clins = next.clins.filter((c) => listed.has(c.number) || used.has(c.id) || !bid.clins.some((x) => x.id === c.id && x.title === "Services"));
  return { ...next, clins: clins.length ? clins : next.clins };
}
