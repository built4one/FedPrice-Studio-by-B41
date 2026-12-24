import { growthByPeriod } from "../engine/calculate";
import type { Bid, Result } from "../engine/types";
import { CAS, CERTIFIED_DATA, FEE_LIMIT, HEALTH_WELFARE, SUBCONTRACT_LIMIT } from "../reference/thresholds";
import { rangeFor } from "../reference/wages";

export type StepId = "solicitation" | "people" | "costs" | "rates" | "price" | "send";

export interface Check {
  id: string;
  /** fix: likely to get the bid rejected or lose money. review: a person should look. pass: checked and fine. */
  level: "fix" | "review" | "pass";
  step: StepId;
  title: string;
  detail: string;
  rule: string | null;
  lines: string[];
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const rate = (n: number) => `$${n.toFixed(2)}`;
const pct = (n: number) => `${(Math.round(n * 1000) / 10).toLocaleString("en-US")}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (xs: string[]) => {
  const u = [...new Set(xs.map((x) => x || "Untitled"))];
  return u.length > 3 ? `${u.slice(0, 3).join(", ")} and ${u.length - 3} more` : u.length > 1 ? `${u.slice(0, -1).join(", ")} and ${u.at(-1)}` : (u[0] ?? "");
};

/** Everything an experienced reviewer would look at before the price leaves the building. Order is by importance. */
export function runChecks(bid: Bid, r: Result, today: number = Date.now()): Check[] {
  const out: Check[] = [];
  const push = (level: Check["level"], id: string, step: StepId, title: string, detail: string, rule: string | null = null, lines: string[] = []) => out.push({ id, level, step, title, detail, rule, lines });
  const has = (key: string) => bid.clauses.some((c) => c.key === key);
  const total = r.total.price;
  const { basics, terms, rates } = bid;
  const setAside = basics.setAside !== "none";

  // Is there a complete price?
  if (total <= 0) {
    push("fix", "empty", "people", "There is nothing priced yet", "Add the people who will do the work, or the things you will buy.");
    return out;
  }
  const priced = bid.periods.filter((p) => p.kind !== "extension");
  const wholeClins = bid.clins.filter((c) => priced.every((p) => r.clins[c.id].periods[p.id].price <= 0));
  if (wholeClins.length) push("fix", "clin-empty", "price", `Nothing is priced under ${names(wholeClins.map((c) => `CLIN ${c.number}`))}`, "Move the lines that belong there, or enter it on the schedule as not separately priced.");
  const emptyClins = bid.clins.filter((c) => !wholeClins.includes(c) && priced.some((p) => r.clins[c.id].periods[p.id].price <= 0));
  if (emptyClins.length) push("review", "clin-gap", "price", `${names(emptyClins.map((c) => `CLIN ${c.number}`))} ${emptyClins.length === 1 ? "has" : "have"} a period with no price`, "A blank on the price schedule can make the whole offer unacceptable. Add a price, or enter it as not separately priced.");
  else if (!wholeClins.length) push("pass", "clin-gap", "price", "Every line item has a price in every period", "No blanks on the price schedule.");
  const noPay = bid.labor.filter((l) => l.pay <= 0);
  if (noPay.length) push("fix", "no-pay", "people", `${names(noPay.map((l) => l.title))} ${noPay.length === 1 ? "has" : "have"} no hourly pay`, "Enter the pay or the subcontractor's rate.", null, noPay.map((l) => l.id));
  const noHours = bid.labor.filter((l) => r.lines.find((x) => x.id === l.id)!.total.hours <= 0);
  if (noHours.length) push("fix", "no-hours", "people", `${names(noHours.map((l) => l.title))} ${noHours.length === 1 ? "has" : "have"} no hours`, "Enter hours or remove the role.", null, noHours.map((l) => l.id));

  const noAmount = bid.costs.filter((c) => bid.periods.every((p) => !(c.amounts[p.id] > 0)));
  if (noAmount.length) push("fix", "no-amount", "costs", `${names(noAmount.map((c) => c.title))} ${noAmount.length === 1 ? "has" : "have"} no amount`, "Enter what it will cost you or remove the line.", null, noAmount.map((c) => c.id));

  // Slips of the keyboard. A yearly salary typed as hourly pay is the common one.
  const salaries = bid.labor.filter((l) => l.pay >= 1000);
  if (salaries.length) push("fix", "salary-as-hourly", "people", `Pay for ${names(salaries.map((l) => l.title))} looks like a yearly salary`, "The pay column is dollars an hour. Divide a salary by 2,080 hours to get hourly pay.", null, salaries.map((l) => l.id));
  const odd = ([["fringe", rates.fringe, 0.9], ["overhead", Math.max(rates.overheadCompany, rates.overheadGovernment), 2], ["G&A", rates.ga, 0.6], ["profit", Math.max(terms.profitLabor, terms.profitSubs, terms.profitCosts), 0.2], ["pay growth", terms.escalation, 0.08]] as const).filter(([, v, limit]) => v > limit);
  if (odd.length) push(odd.some(([, v, limit]) => v > limit * 3) ? "fix" : "review", "odd-rates", "rates", `Check your ${names(odd.map(([n]) => n))}`, `${odd.map(([n, v]) => `${n === "G&A" ? n : n[0].toUpperCase() + n.slice(1)} is ${pct(v)}`).join(", ")}. That is far above what buyers usually see. If it isn't a typing slip, be ready to explain it.`);

  // Are the numbers yours?
  if (rates.origin === "placeholder") push("fix", "placeholder-rates", "rates", "Your indirect rates are placeholders", "These are example percentages, not yours. If you win at them, you could lose money on every hour. Work out your own on the Rates page.");
  else push("pass", "placeholder-rates", "rates", `Priced with your own rates: ${rates.name}`, rates.origin === "approved" ? "Marked as approved by the Government." : "Your own estimate.");
  const guessed = bid.labor.filter((l) => l.payOrigin === "bls" || l.payOrigin === "placeholder");
  if (guessed.length) push("review", "guessed-pay", "people", `${plural(guessed.length, "role")} still ${guessed.length === 1 ? "uses" : "use"} estimated pay`, `Replace the market estimate for ${names(guessed.map((l) => l.title))} with what you will really pay, or an offer letter.`, null, guessed.map((l) => l.id));

  // Wage floors.
  const covered = bid.labor.filter((l) => l.covered);
  const under = covered.filter((l) => l.covered!.wage > 0 && l.pay < l.covered!.wage);
  if (under.length) push("fix", "wage-floor", "people", `Pay is below the legal minimum for ${names(under.map((l) => l.title))}`, `The wage determination requires ${under.map((l) => `${rate(l.covered!.wage)} for ${l.covered!.occupation || l.title}`).slice(0, 3).join(", ")}.`, "FAR 52.222-41", under.map((l) => l.id));
  else if (covered.length) push("pass", "wage-floor", "people", "Pay meets the wage determination for every covered worker", "Checked against the wages you entered.", "FAR 52.222-41");
  const hwFloor = has("sick-leave") ? HEALTH_WELFARE.withSickLeave : HEALTH_WELFARE.standard;
  const lowHw = covered.filter((l) => l.covered!.healthWelfare < hwFloor);
  if (lowHw.length) push("review", "health-welfare", "people", `Health and welfare is under ${rate(hwFloor)} an hour for ${names(lowHw.map((l) => l.title))}`, `${rate(hwFloor)} is the current rate${has("sick-leave") ? " for contracts with the paid sick leave clause" : ""}. Use the rate in your wage determination if it is different.`, HEALTH_WELFARE.source, lowHw.map((l) => l.id));
  if (has("service-wages") && !covered.length) push("review", "service-wages", "people", "The solicitation has service contract wage rules, but no role is marked as covered", "Find each hourly service job in the wage determination and mark it, or confirm that everyone is an exempt professional.", "FAR 52.222-41");
  if (covered.length && bid.periods.length > 1 && terms.escalation > 0) push("pass", "wage-growth", "rates", "Covered workers are priced with no yearly growth", "Wage determination increases are paid through a price adjustment, so the clause bars pricing them in now.", "FAR 52.222-43");

  // Pay against the market.
  const market = bid.labor.filter((l) => l.who === "employee" && !l.covered && l.pay > 0).map((l) => ({ l, range: rangeFor(l, basics.state, today) })).filter((x) => x.range);
  const low = market.filter((x) => x.l.pay < x.range!.low * 0.92);
  const high = market.filter((x) => x.l.pay > x.range!.high * 1.25);
  if (low.length) push("review", "pay-low", "people", `Pay looks low for ${names(low.map((x) => x.l.title))}`, `Three out of four people in this job earn more than ${rate(low[0].range!.low)} an hour. The buyer may doubt you can hire.`, has("professional-pay") ? "FAR 52.222-46" : "FAR 15.404-1(d)", low.map((x) => x.l.id));
  if (high.length) push("review", "pay-high", "people", `Pay looks high for ${names(high.map((x) => x.l.title))}`, `Most people in this job earn less than ${rate(high[0].range!.high)} an hour. Explain the clearance or skill that justifies it.`, "FAR 15.404-1(b)", high.map((x) => x.l.id));
  if (market.length && !low.length && !high.length) push("pass", "pay-market", "people", "Pay is in line with the market", "Compared with Bureau of Labor Statistics wages for each job.");

  // Hours.
  const over = bid.labor.flatMap((l) => bid.periods.filter((p) => (l.hours[p.id] ?? 0) > 0).map((p) => ({ l, people: l.hours[p.id] / ((terms.hoursPerYear * p.months) / 12) })));
  if (terms.hoursPerYear > 1960) push("review", "full-year", "rates", `A full-time year is set to ${terms.hoursPerYear.toLocaleString("en-US")} hours`, "2,080 is every weekday with no holidays, vacation or sick time. Most companies plan on 1,860 to 1,920.");
  const slivers = over.filter((x) => x.people > 0 && x.people < 0.02);
  if (slivers.length) push("review", "slivers", "people", `Very few hours for ${names(slivers.map((x) => x.l.title))}`, "Under 2% of a person. Check that you didn't enter people where hours belong.", null, [...new Set(slivers.map((x) => x.l.id))]);

  // Profit.
  const costClins = bid.clins.filter((c) => c.type === "cost");
  if (costClins.length) {
    const limit = basics.work === "research" ? FEE_LIMIT.research : FEE_LIMIT.other;
    const bad = costClins.filter((c) => r.clins[c.id].total.cost > 0 && r.clins[c.id].total.profit / r.clins[c.id].total.cost > limit + 0.00005);
    if (bad.length) push("fix", "fee-limit", "rates", `Fee on ${names(bad.map((c) => `CLIN ${c.number}`))} is above the legal limit of ${pct(limit)}`, `Fixed fee on a cost-reimbursement contract can't be more than ${pct(limit)} of estimated cost${basics.work === "research" ? " for research" : ""}.`, FEE_LIMIT.source);
    else push("pass", "fee-limit", "rates", `Fee is within the ${pct(limit)} legal limit`, "Applies to cost-plus-fixed-fee line items.", FEE_LIMIT.source);
  }
  if (r.total.profit <= 0) push("fix", "no-profit", "rates", "This price has no profit in it", `You would ${r.total.profit < -0.5 ? `lose ${usd(-r.total.profit)}` : "only break even"} if everything goes to plan.`);
  else if (r.profitRate < 0.03) push("review", "thin-profit", "rates", `Profit is only ${pct(r.profitRate)} of cost`, "A small mistake in hours or pay would wipe it out.");
  if (bid.clins.some((c) => c.type === "tm") && bid.costs.some((c) => bid.clins.find((x) => x.id === c.clinId)?.type === "tm" && !c.fixedByGovernment)) push("pass", "tm-profit", "costs", "No profit on time-and-materials travel or materials", "The Government doesn't pay it, so it is left out.", "FAR 52.232-7(b)(7)");

  // Subcontracting share on a set-aside.
  const subTotal = [...bid.labor.filter((l) => l.who === "subcontractor"), ...bid.costs.filter((c) => c.kind === "subcontract")].filter((l) => !l.similarlySituated).reduce((t, l) => t + r.lines.find((x) => x.id === l.id)!.total.subs, 0);
  if (setAside && basics.role === "prime") {
    const limit = SUBCONTRACT_LIMIT[basics.work];
    const base = basics.work === "services" || basics.work === "research" ? total : Math.max(1, total - r.total.materials);
    const share = subTotal / base;
    if (share > limit) push("fix", "sub-limit", "costs", `Subcontractors get ${pct(share)} of the money. The limit is ${pct(limit)}`, "On this set-aside, move work to your own people or to a small business with the same status you have.", SUBCONTRACT_LIMIT.source);
    else if (share > limit - 0.05) push("review", "sub-limit", "costs", `Subcontractors get ${pct(share)}, close to the ${pct(limit)} limit`, "A small change during the contract could put you over.", SUBCONTRACT_LIMIT.source);
    else push("pass", "sub-limit", "costs", `Subcontractors get ${pct(share)}, under the ${pct(limit)} limit`, "Counts subcontractors that don't share your small-business status.", SUBCONTRACT_LIMIT.source);
  }

  // Shape of the price across the years.
  const growth = growthByPeriod(bid.periods, terms.escalation);
  const perHour = bid.periods.map((p, i) => {
    const labor = r.lines.filter((l) => l.kind === "labor");
    const hours = labor.reduce((t, l) => t + l.periods[p.id].hours, 0);
    return hours > 0 ? labor.reduce((t, l) => t + l.periods[p.id].price, 0) / hours / growth[i] : null;
  });
  const known = perHour.filter((x): x is number => x !== null);
  if (known.length > 1) {
    const spread = Math.max(...known) / Math.min(...known) - 1;
    if (spread > 0.15) push("review", "unbalanced", "price", "The average hourly price jumps between periods", `The highest period is ${pct(spread)} above the lowest after normal pay growth. The buyer can reject prices that look lopsided.`, "FAR 15.404-1(g)");
    else push("pass", "unbalanced", "price", "Prices are even across the years", "No period stands out after normal pay growth.", "FAR 15.404-1(g)");
  }
  if (bid.periods.filter((p) => p.kind !== "extension").length > 1 && bid.labor.some((l) => !l.covered)) {
    if (terms.escalation < 0.01) push("review", "growth", "rates", "Almost no pay growth in the option years", "You are held to these option prices. Raises you give later would come out of your profit.");
    else if (terms.escalation > 0.05) push("review", "growth", "rates", `Yearly pay growth of ${pct(terms.escalation)} is high`, "Be ready to show where it comes from. Recent private-industry wage growth is near 3%.");
  }
  if (has("extend-services") && !bid.periods.some((p) => p.kind === "extension")) push("review", "extension", "solicitation", "The solicitation can be extended six months, and that isn't priced", "If the buyer counts the extension in the evaluated price, a missing figure hurts you. Add a six-month extension period.", "FAR 52.217-8");

  // Rules that depend on size.
  const certified = basics.department === "defense" ? CERTIFIED_DATA.defense : CERTIFIED_DATA.civilian;
  if (!basics.competed && total >= certified) push("review", "certified-data", "send", "You may have to certify your cost data", `This isn't competed and is above ${usd(certified)}. Ask the contracting officer which exception applies, or prepare a certified cost proposal.`, CERTIFIED_DATA.source);
  if (basics.setAside === "none" && total >= CAS.contract) push("review", "cas", "send", "Cost Accounting Standards may apply", `The contract is above ${usd(CAS.contract)}. Small businesses are exempt.`, CAS.source);
  if (basics.statedBudget && total > basics.statedBudget) push("review", "budget", "price", `The price is ${usd(total - basics.statedBudget)} over the Government's stated budget`, "Offers above the stated amount are often set aside without discussion.");

  // Can you defend it?
  const noBasis = [...bid.labor, ...bid.costs].filter((l) => !l.basis.trim());
  if (noBasis.length) push("review", "basis", noBasis.some((l) => "hours" in l) ? "people" : "costs", `${plural(noBasis.length, "line")} ${noBasis.length === 1 ? "has" : "have"} no explanation`, "Say in a sentence how you got the hours or the amount. It goes in your price narrative and answers the buyer's first question.", null, noBasis.map((l) => l.id));
  else push("pass", "basis", "people", "Every line has an explanation", "Used in the price narrative.");
  const open = bid.requirements.filter((q) => q.status === "open");
  if (open.length) push("review", "requirements", "send", `${plural(open.length, "pricing instruction")} not checked off`, "These come from the solicitation. Missing one can get you rejected before anyone reads your price.");
  if (basics.role === "sub") push("review", "to-prime", "send", "Send the prime the prices-only version", "Your pay and indirect rates are private. If the Government needs them, send them to the contracting officer directly.");
  if (basics.dueDate) {
    const days = Math.ceil((Date.parse(`${basics.dueDate}T23:59:59`) - today) / 86_400_000);
    if (days < 0) push("review", "due", "solicitation", "The due date has passed", "Check for an amendment that moved it.");
    else if (days <= 3) push("review", "due", "send", days <= 1 ? "Due within a day" : `Due in ${days} days`, "Portals get slow near the deadline. Aim to submit a day early.");
  }
  const order = { fix: 0, review: 1, pass: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
