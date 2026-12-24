import type { IndirectRates } from "../engine/types";

/** Where a line from a company's books belongs under Federal cost rules. */
export type Bucket = "direct_labor" | "overhead_labor" | "ga_labor" | "fringe" | "overhead" | "ga" | "direct_cost" | "unallowable" | "ignore" | "unsorted";

export const BUCKETS: Record<Bucket, { name: string; help: string }> = {
  direct_labor: { name: "Billable pay", help: "Wages for hours worked on contracts" },
  overhead_labor: { name: "Support pay", help: "Wages for people who support contract work but don't bill it: unbilled time, supervisors, training" },
  ga_labor: { name: "Office pay", help: "Wages for running the company: owner, finance, HR, sales and proposals" },
  fringe: { name: "Fringe", help: "Payroll taxes, health plan, retirement, paid leave, workers' compensation" },
  overhead: { name: "Overhead", help: "Costs of supporting contract staff: their workspace, tools, training" },
  ga: { name: "G&A", help: "Costs of running the whole company: accounting, legal, insurance, head office" },
  direct_cost: { name: "Contract costs", help: "Travel, materials and subcontractors bought for a specific contract" },
  unallowable: { name: "Not allowed", help: "The Government won't pay for these, so they stay out of your rates" },
  ignore: { name: "Leave out", help: "Not a cost: income, loans, owner draws" },
  unsorted: { name: "Needs a choice", help: "Pick where this belongs" },
};

export interface Account {
  id: string;
  name: string;
  amount: number;
  bucket: Bucket;
  why: string;
  /** FAR cost principle, when one decides the answer. */
  rule: string | null;
}

interface Rule {
  match: RegExp;
  bucket: Bucket;
  why: string;
  rule?: string;
}

// First match wins, so the costs the Government refuses are tested before the general words they contain.
const RULES: Rule[] = [
  { match: /\b(alcohol|liquor|bar tab|wine)\b/i, bucket: "unallowable", why: "Alcohol is never paid for", rule: "FAR 31.205-51" },
  { match: /entertain|\bgifts?\b|ticket|golf|social (event|club)|country club/i, bucket: "unallowable", why: "Entertainment and gifts are never paid for", rule: "FAR 31.205-14" },
  { match: /interest (income|earned)/i, bucket: "ignore", why: "This is income" },
  { match: /interest|loan fee|finance charge|line of credit|bond discount/i, bucket: "unallowable", why: "Interest on borrowing is never paid for", rule: "FAR 31.205-20" },
  { match: /bad debt|write[- ]?off|uncollect/i, bucket: "unallowable", why: "Bad debts are never paid for", rule: "FAR 31.205-3" },
  { match: /donat|charit|^(?!.*(401|retire|pension|health|hsa|benefit)).*contribution/i, bucket: "unallowable", why: "Donations are never paid for", rule: "FAR 31.205-8" },
  { match: /fine|penalt|late fee|parking violation/i, bucket: "unallowable", why: "Fines and penalties are never paid for", rule: "FAR 31.205-15" },
  { match: /lobby|political/i, bucket: "unallowable", why: "Lobbying is never paid for", rule: "FAR 31.205-22" },
  { match: /federal income tax|income tax(es)? (expense|- ?federal)|estimated tax/i, bucket: "unallowable", why: "Federal income tax is never paid for", rule: "FAR 31.205-41(b)" },
  { match: /goodwill|amortization of goodwill/i, bucket: "unallowable", why: "Goodwill is never paid for", rule: "FAR 31.205-49" },
  { match: /advertis|sponsor|trade ?show|promotional|swag|public relations/i, bucket: "unallowable", why: "Most advertising is not paid for. Help-wanted ads are an exception: move those to G&A", rule: "FAR 31.205-1" },
  { match: /owner'?s? (draw|distribution)|distribution|dividend|loan principal|principal payment/i, bucket: "ignore", why: "Not an expense" },
  { match: /\b(revenue|sales|income|billings?)\b(?!.*(tax|commission|salar|wage|staff|rep))/i, bucket: "ignore", why: "This is income" },

  { match: /payroll tax|fica|futa|suta|social security|medicare|employer tax|unemployment/i, bucket: "fringe", why: "Payroll taxes follow pay" },
  { match: /health|medical|dental|vision|life insurance|disability|hsa\b|benefit/i, bucket: "fringe", why: "Employee benefits follow pay" },
  { match: /401|retire|pension|profit sharing/i, bucket: "fringe", why: "Retirement contributions follow pay" },
  { match: /vacation|\bpto\b|paid time off|holiday|sick (leave|pay)|\bleave\b|bonus/i, bucket: "fringe", why: "Paid time off and bonuses follow pay" },
  { match: /workers'? ?comp/i, bucket: "fringe", why: "Workers' compensation follows pay" },

  { match: /direct (labor|salar|wage|payroll)|billable|contract labor(?!.*sub)|cost of (labor|services).*(labor|wage|salar)/i, bucket: "direct_labor", why: "Pay for contract work" },
  { match: /(overhead|indirect|bench|unbilled|unbillable|training|supervis).*(labor|salar|wage|payroll|time)|(labor|salar|wage|payroll).*(overhead|indirect|bench|unbilled|unbillable|training|supervis)/i, bucket: "overhead_labor", why: "Pay for people supporting contract work" },
  { match: /(officer|owner|executive|admin|g&a|office|management|finance|hr|sales|business development|b&p|proposal|marketing).*(labor|salar|wage|payroll|pay|compensation)|(labor|salar|wage|payroll|compensation).*(officer|owner|executive|admin|g&a|office|management|finance|hr|sales|business development|b&p|proposal)|b&p|bid and proposal/i, bucket: "ga_labor", why: "Pay for running the company" },
  { match: /subcontract|1099|consultants?\b.*(project|contract|direct)|direct (material|travel|cost|expense)|project (material|travel|expense|cost)|reimburs|billable (travel|expense|material)|job (material|supplies)|cost of goods/i, bucket: "direct_cost", why: "Bought for a specific contract" },

  { match: /account|bookkeep|audit|\bcpa\b|legal|attorney|professional fee|payroll (service|processing)|bank (fee|charge|service)|tax prep/i, bucket: "ga", why: "Cost of running the company" },
  { match: /software|saas|cloud|hosting|computer|laptop|\bit\b|equipment|tools|cyber|security/i, bucket: "overhead", why: "Tools for contract staff. Move office-only systems to G&A" },
  { match: /insurance|licen[cs]|dues|subscription|membership|registration|state tax|business tax|franchise tax|property tax/i, bucket: "ga", why: "Cost of running the company" },
  { match: /recruit|hiring|background check/i, bucket: "ga", why: "Recruiting is allowed, and usually sits in G&A" },
  { match: /training|education|certif|conference/i, bucket: "overhead", why: "Keeps contract staff qualified" },
  { match: /rent|lease|utilit|electric|internet|telephone|phone|cell|janitor|repair|mainten|office supplies|supplies|postage|shipping|printing|depreciation/i, bucket: "ga", why: "Head office cost. Move it to overhead if contract staff work there" },
  { match: /travel|mileage|lodging|airfare|meals|auto|vehicle|fuel/i, bucket: "ga", why: "Company travel. Move trips billed to a contract to contract costs" },
  { match: /\b(salar|wage|payroll|labor)/i, bucket: "unsorted", why: "Split this between billable, support and office pay" },
];

export function sortAccount(name: string): Pick<Account, "bucket" | "why" | "rule"> {
  const hit = RULES.find((r) => r.match.test(name));
  return hit ? { bucket: hit.bucket, why: hit.why, rule: hit.rule ?? null } : { bucket: "unsorted", why: "Not recognized", rule: null };
}

const NUMBER = /^\(?-?\$?\s*[\d,]+(\.\d+)?\)?$/;
export function parseMoney(raw: string): number | null {
  const s = raw.trim();
  if (!s || !NUMBER.test(s)) return null;
  const n = Number(s.replace(/[$,()\s]/g, ""));
  if (!Number.isFinite(n)) return null;
  return /^\(|^-|^\$-/.test(s) ? -Math.abs(n) : n;
}

/** Splits one line of CSV or pasted spreadsheet text, honoring quotes. */
export function splitRow(line: string, separator: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === separator) {
      out.push(cell);
      cell = "";
    } else cell += c;
  }
  out.push(cell);
  return out.map((s) => s.trim());
}

/**
 * Reads a profit-and-loss report exported from accounting software: a name and one or more amount columns.
 * With several columns, a "Total" column wins; otherwise the only or last amount is used.
 */
export function readBooks(rows: string[][]): Account[] {
  const header = rows.findIndex((r) => r.some((c) => /^(ytd )?total$/i.test(c.trim())));
  const totalColumn = header >= 0 ? rows[header].findIndex((c) => /^(ytd )?total$/i.test(c.trim())) : -1;
  const out: Account[] = [];
  let income = false;
  rows.forEach((cells, i) => {
    const name = (cells.find((c) => c && parseMoney(c) === null) ?? "").replace(/^\d{3,6}[\s·:-]+/, "").trim();
    if (/^(ordinary )?(income|revenue|sales)$/i.test(name)) income = true;
    if (/^(cost of (goods|sales|services)|cogs|expenses?|operating expenses|direct costs|indirect costs)/i.test(name)) income = false;
    const amounts = cells.map(parseMoney);
    const amount = totalColumn > 0 && amounts[totalColumn] != null ? amounts[totalColumn] : amounts.filter((a) => a !== null).at(-1);
    if (!name || amount == null || amount === 0) return;
    if (/^(sub)?total\b|^gross (profit|margin)|^net (income|operating|other|profit|loss|ordinary)/i.test(name)) return;
    const sorted = income ? { bucket: "ignore" as const, why: "This is income", rule: null } : sortAccount(name);
    out.push({ id: `a${i}`, name, amount, ...sorted });
  });
  return out;
}

export interface RateStep {
  name: string;
  pool: number;
  base: number;
  rate: number;
  poolLabel: string;
  baseLabel: string;
}

export interface RateBuild {
  steps: RateStep[];
  rates: Pick<IndirectRates, "fringe" | "overheadCompany" | "overheadGovernment" | "ga" | "gaBase">;
  unallowable: number;
  unsorted: number;
  problems: string[];
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : 0);
const four = (n: number) => Math.round(n * 10000) / 10000;

/** Turns sorted costs into fringe, overhead and G&A rates using the usual three-pool method for a services company. */
export function buildRates(accounts: Account[], gaBase: IndirectRates["gaBase"] = "total_cost"): RateBuild {
  const of = (b: Bucket) => accounts.filter((a) => a.bucket === b).reduce((t, a) => t + a.amount, 0);
  const direct = of("direct_labor");
  const overheadPay = of("overhead_labor");
  const gaPay = of("ga_labor");
  const allPay = direct + overheadPay + gaPay;
  const fringeRate = ratio(of("fringe"), allPay);
  const overheadPool = of("overhead") + overheadPay * (1 + fringeRate);
  const overheadBase = direct * (1 + fringeRate);
  const overheadRate = ratio(overheadPool, overheadBase);
  const gaPool = of("ga") + gaPay * (1 + fringeRate);
  const gaCosts = overheadBase + overheadPool + (gaBase === "total_cost" ? of("direct_cost") : 0);
  const gaRate = ratio(gaPool, gaCosts);

  const problems: string[] = [];
  if (direct <= 0) problems.push("Add the pay for hours your people bill to contracts. Every rate is measured against it.");
  if (of("fringe") <= 0 && allPay > 0) problems.push("No fringe costs yet. Every employer pays at least payroll taxes, about 8% of pay.");
  if (fringeRate > 0.6) problems.push("Fringe is above 60% of pay, which is unusual. Check that no wages were sorted into fringe.");
  if (overheadRate > 1.5) problems.push("Overhead is above 150%, which is unusual for a services company. Check that billable pay is complete.");
  if (gaRate > 0.4) problems.push("G&A is above 40%. That happens to new companies with little contract work yet. Use a budget for the year you will perform the contract.");
  if (gaPay <= 0 && allPay > 0) problems.push("No office pay yet. Include the owner's time spent running the company, finance and proposals.");
  return {
    steps: [
      { name: "Fringe", pool: of("fringe"), base: allPay, rate: fringeRate, poolLabel: "Payroll taxes, benefits and paid leave", baseLabel: "All pay" },
      { name: "Overhead", pool: overheadPool, base: overheadBase, rate: overheadRate, poolLabel: "Support costs, and support pay with its fringe", baseLabel: "Billable pay with its fringe" },
      { name: "G&A", pool: gaPool, base: gaCosts, rate: gaRate, poolLabel: "Company costs, and office pay with its fringe", baseLabel: gaBase === "total_cost" ? "Everything it costs to do contract work" : "Contract work, without materials and subcontracts" },
    ],
    rates: { fringe: four(fringeRate), overheadCompany: four(overheadRate), overheadGovernment: four(overheadRate), ga: four(gaRate), gaBase },
    unallowable: of("unallowable"),
    unsorted: of("unsorted"),
    problems,
  };
}

/** The same method for a company with no books to import: plain questions, one per pool. */
export const QUESTIONS: Array<{ id: string; name: string; bucket: Bucket; ask: string; hint: string }> = [
  { id: "q1", name: "Billable pay", bucket: "direct_labor", ask: "Pay for hours your people bill to contracts", hint: "Yearly wages for contract work, before taxes and benefits" },
  { id: "q2", name: "Support pay", bucket: "overhead_labor", ask: "Pay for contract staff when they aren't billing", hint: "Training, time between contracts, supervisors who don't bill" },
  { id: "q3", name: "Office pay", bucket: "ga_labor", ask: "Pay for running the company", hint: "Owner, bookkeeping, HR, sales and writing proposals" },
  { id: "q4", name: "Payroll taxes and workers' compensation", bucket: "fringe", ask: "Payroll taxes and workers' compensation", hint: "Often 9% to 12% of all pay" },
  { id: "q5", name: "Health and retirement", bucket: "fringe", ask: "Health, dental and retirement contributions", hint: "Your share only, not what employees pay" },
  { id: "q6", name: "Paid leave", bucket: "fringe", ask: "Paid holidays, vacation and sick time", hint: "The pay for days off, if it isn't already in the wages above" },
  { id: "q7", name: "Staff tools and training", bucket: "overhead", ask: "Tools, software and training for contract staff", hint: "Laptops, licenses, certifications" },
  { id: "q8", name: "Staff workspace", bucket: "overhead", ask: "Workspace for contract staff", hint: "Leave at zero if everyone works at the customer's site or from home" },
  { id: "q9", name: "Head office", bucket: "ga", ask: "Head office costs", hint: "Office rent, phones, internet, supplies" },
  { id: "q10", name: "Accounting, legal and insurance", bucket: "ga", ask: "Accounting, legal and business insurance", hint: "Include bank fees and licenses" },
  { id: "q11", name: "Subcontractors, travel and materials", bucket: "direct_cost", ask: "Subcontractors, travel and materials bought for contracts", hint: "Costs you bill to a specific contract" },
];

/** Used until a company works out its own. Labeled as placeholders everywhere they appear. */
export const PLACEHOLDER_RATES: IndirectRates = {
  setId: null,
  name: "Placeholder rates",
  origin: "placeholder",
  fringe: 0.32,
  overheadCompany: 0.2,
  overheadGovernment: 0.12,
  ga: 0.12,
  gaBase: "total_cost",
  handling: 0,
  coveredPayroll: 0.2,
};
