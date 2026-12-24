import type { Bid, IndirectRates } from "./engine/types";
import { emptyBid, newCost, newLabor, setPeriods, spreadAmount, spreadHours, tripCost } from "./engine/new-bid";
import { scan, toRequirement } from "./reader/scan";
import { SAMPLE_PAGES } from "./sample-solicitation";

export const SAMPLE_RATES: IndirectRates = { setId: null, name: "Sample company, 2027 budget", origin: "estimate", fringe: 0.314, overheadCompany: 0.185, overheadGovernment: 0.112, ga: 0.128, gaBase: "total_cost", handling: 0.02, coveredPayroll: 0.2 };

export const SAMPLE_NUMBER = "SAMPLE-27-Q-0100";

/** A complete example bid for a made-up company. Two things are left unfinished on purpose, so the checks have something to show. */
export function sampleBid(): Bid {
  const s = scan(SAMPLE_PAGES);
  let b = emptyBid("IT Service Desk and Network Support", SAMPLE_RATES);
  b.basics = { ...b.basics, solicitation: SAMPLE_NUMBER, agency: "Example Federal Agency", dueDate: s.dueDate!.value, startDate: s.startDate!.value, setAside: "small", evaluation: "tradeoff", state: "VA", naics: "541513" };
  b.clins = [
    { id: "c1", number: "0001", title: "IT service desk and network support", type: "ffp" },
    { id: "c2", number: "0002", title: "Travel to field offices", type: "ffp" },
  ];
  b = setPeriods(b, s.periods!.value.filter((p) => p.kind !== "extension"));
  b.clauses = s.clauses;
  b.requirements = s.requirements.map(toRequirement).map((r, i) => (i === 0 ? { ...r, status: "done" as const } : r));
  const full = (people: number) => spreadHours(b, 1880 * people);
  const on = { site: "government" as const, payOrigin: "yours" as const };
  b.labor = [
    newLabor(b, "Project manager", { id: "l1", ...on, pay: 64.5, hours: full(1), basis: "One full-time on-site project manager. The statement of work requires it in paragraph 3.3." }),
    newLabor(b, "Senior network engineer", { id: "l2", ...on, soc: "15-1241", pay: 68, hours: full(1), basis: "One engineer keeps 62 switches, 140 access points and 48 virtual servers running, based on our current support contract." }),
    newLabor(b, "Systems administrator", { id: "l3", ...on, pay: 52.25, hours: full(1), basis: "One administrator for patching, backups and accounts across 48 virtual servers." }),
    newLabor(b, "Service desk technician", { id: "l4", ...on, level: "typical", pay: 31.5, hours: full(4), basis: "1,900 tickets a month at 20 minutes each is 633 hours. Four technicians bill 627 hours a month and cover the 11-hour day." }),
    newLabor(b, "Cybersecurity analyst", { id: "l5", who: "subcontractor", company: "Sample Cyber LLC", site: "government", soc: "15-1212", level: "typical", pay: 104, payOrigin: "yours", hours: full(0.5), similarlySituated: false, basis: "" }),
  ];
  const trip = { city: "Huntsville", state: "AL", trips: 4, people: 2, nights: 3, airfare: 420, ground: 160, lodging: 146, meals: 74, fiscalYear: 2027 };
  b.costs = [
    newCost(b, "travel", "Field office visits, Huntsville", { id: "x1", clinId: "c2", trip, amounts: spreadAmount(b, tripCost(trip)), escalate: true, basis: "Four trips a year, two people for three nights, from paragraph 3.5. Lodging and meals are GSA rates for Huntsville." }),
    newCost(b, "software", "Ticketing and remote support licenses", { id: "x2", amounts: spreadAmount(b, 14400), basis: "Eight named users at $150 a month from our current vendor agreement." }),
  ];
  return b;
}
