/** Clauses and phrases that change a price, in plain words. The scanner looks for these in the solicitation. */
export interface Clause {
  key: string;
  ref: string;
  name: string;
  /** What it means for the person pricing the bid. */
  meaning: string;
  match: RegExp;
}

export const CLAUSES: Clause[] = [
  { key: "extend-services", ref: "FAR 52.217-8", name: "Option to extend services", meaning: "The Government can add up to six months at your last rates. Buyers often count those months in the evaluated price, so price them.", match: /52\.217-8\b/ },
  { key: "extend-term", ref: "FAR 52.217-9", name: "Option to extend the term", meaning: "The Government decides each option year. You are held to the option prices you give now.", match: /52\.217-9\b/ },
  { key: "evaluate-options", ref: "FAR 52.217-5", name: "Options are evaluated", meaning: "Your total for the base and all option years is what gets compared.", match: /52\.217-5\b/ },
  { key: "subcontract-limit", ref: "FAR 52.219-14", name: "Limits on subcontracting", meaning: "On a set-aside, only part of the money can go to subcontractors that don't share your small-business status: half for services.", match: /52\.219-14\b/ },
  { key: "service-wages", ref: "FAR 52.222-41", name: "Service contract wages", meaning: "Hourly service workers must get at least the wage and benefits in the attached wage determination.", match: /52\.222-41\b|service contract (act|labor standards)/i },
  { key: "wage-adjustment", ref: "FAR 52.222-43", name: "Wage price adjustment", meaning: "Wage determination increases are paid for later. Don't add pay growth for those workers in the option years.", match: /52\.222-4(3|4)\b/ },
  { key: "sick-leave", ref: "FAR 52.222-62", name: "Paid sick leave", meaning: "Workers earn up to 56 hours of paid sick leave a year. The lower health and welfare rate applies.", match: /52\.222-62\b/ },
  { key: "construction-wages", ref: "FAR 52.222-6", name: "Construction wages", meaning: "Trades must get at least the Davis-Bacon wage and fringe for the county.", match: /52\.222-6\b|davis[- ]bacon/i },
  { key: "professional-pay", ref: "FAR 52.222-46", name: "Professional pay is evaluated", meaning: "Low salaries can count against you. Be ready to show your pay and benefits are enough to keep people.", match: /52\.222-46\b/ },
  { key: "cost-data", ref: "FAR 52.215-20", name: "Cost or pricing data", meaning: "The buyer can ask for the cost behind your price. Read exactly which breakdown they want.", match: /52\.215-2(0|1)\b|table 15-2/i },
  { key: "tm-payments", ref: "FAR 52.232-7", name: "Time-and-materials payments", meaning: "Hourly rates include everything, profit too. Materials and travel are billed at cost with no profit.", match: /52\.232-7\b/ },
  { key: "allowable-cost", ref: "FAR 52.216-7", name: "Allowable cost and payment", meaning: "You are paid actual allowable cost, so you need an accounting system the Government accepts and yearly rate submissions.", match: /52\.216-7\b/ },
  { key: "limited-funds", ref: "FAR 52.232-20 or 52.232-22", name: "Limits on cost or funds", meaning: "You must warn the Government before spending reaches the funded amount, or you carry the overrun.", match: /52\.232-2(0|2)\b/ },
  { key: "funds-available", ref: "FAR 52.232-18", name: "Subject to available funds", meaning: "Award waits for funding. Plan for a later start and a longer price validity.", match: /52\.232-1(8|9)\b/ },
  { key: "bonds", ref: "FAR 52.228-15", name: "Bonds", meaning: "Performance and payment bonds are required. Get the premium quoted and put it in the price.", match: /52\.228-1(5|6)\b|performance and payment bonds?/i },
  { key: "insurance", ref: "FAR 52.228-5", name: "Insurance on Government property", meaning: "Minimum insurance is required. Check your policy limits and price any increase.", match: /52\.228-5\b/ },
  { key: "cyber", ref: "DFARS 252.204-7012 or 7021", name: "Defense cybersecurity (CMMC)", meaning: "You need the stated cybersecurity level to win. Assessment and tools are real costs: put them in overhead or as a direct cost.", match: /252\.204-70(12|19|20|21|25)\b|\bCMMC\b/ },
  { key: "schedule-fee", ref: "GSAR 552.238-80", name: "GSA Schedule fee", meaning: "Schedule prices must include GSA's 0.75% Industrial Funding Fee, which you pay back each quarter.", match: /552\.238-80\b|industrial funding fee/i },
  { key: "lowest-price", ref: "FAR 15.101-2", name: "Lowest price wins", meaning: "Once you are technically acceptable, only price matters. Extra quality in the price won't be rewarded.", match: /lowest[- ]price(d)?,? technically[- ]acceptable|\bLPTA\b/i },
  { key: "realism", ref: "FAR 15.404-1(d)", name: "Realism review", meaning: "The buyer will check whether your price is too low to do the work. Explain any low rate.", match: /(cost|price) realism/i },
  { key: "unbalanced", ref: "FAR 15.404-1(g)", name: "Unbalanced prices", meaning: "Prices that are high in one year and low in another can get you rejected.", match: /unbalanced (pricing|price|offer|bid)/i },
];
export const clause = (key: string) => CLAUSES.find((c) => c.key === key);
