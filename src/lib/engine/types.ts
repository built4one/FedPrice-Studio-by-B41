import { z } from "zod";

const id = z.string().min(1).max(60);
const text = (max = 300) => z.string().max(max);
const amount = z.number().finite().min(0).max(1e12);
/** A share stored as a fraction: 0.32 is 32%. */
const share = z.number().finite().min(0).max(5);

/** Where a number came from. Shown beside it everywhere, so nobody mistakes a guess for a fact. */
export const Origin = z.enum(["yours", "bls", "solicitation", "placeholder"]);
export type Origin = z.infer<typeof Origin>;

/** passthrough is a line item paid at actual cost with no profit, the usual way travel is bought on a fixed-price contract. */
export const PricingType = z.enum(["ffp", "tm", "cost", "passthrough"]);
export type PricingType = z.infer<typeof PricingType>;

export const Period = z.object({
  id,
  name: text(80),
  /** An extension is the up-to-six-month period under FAR 52.217-8. It is priced at the last period's rates. */
  kind: z.enum(["base", "option", "extension"]),
  months: z.number().positive().max(120),
});
export type Period = z.infer<typeof Period>;

export const Clin = z.object({ id, number: text(20), title: text(200), type: PricingType });
export type Clin = z.infer<typeof Clin>;

const perPeriod = z.record(id, amount);

export const LaborLine = z.object({
  id,
  clinId: id,
  title: text(160),
  /** BLS occupation code used for the pay check. */
  soc: z.string().max(10).nullable(),
  level: z.enum(["entry", "typical", "senior"]),
  who: z.enum(["employee", "subcontractor"]),
  company: text(160).default(""),
  /** Subcontractor counts as "similarly situated": a small business with the same status the set-aside requires. */
  similarlySituated: z.boolean().default(false),
  site: z.enum(["company", "government"]),
  /** Hourly pay for an employee, or the hourly rate a subcontractor charges you. */
  pay: amount,
  payOrigin: Origin,
  hours: perPeriod,
  /** Service Contract Labor Standards position: pay and fringe floors from the wage determination. */
  covered: z.object({ occupation: text(160), wage: amount, healthWelfare: amount }).nullable(),
  basis: text(4000).default(""),
});
export type LaborLine = z.infer<typeof LaborLine>;

export const Trip = z.object({
  city: text(80),
  state: z.string().max(2),
  trips: amount,
  people: amount,
  nights: amount,
  airfare: amount,
  ground: amount,
  lodging: amount,
  meals: amount,
  /** Fiscal year of the GSA rates, or null when typed by hand. */
  fiscalYear: z.number().int().nullable(),
});
export type Trip = z.infer<typeof Trip>;

export const CostKind = z.enum(["travel", "material", "equipment", "software", "subcontract", "other"]);
export type CostKind = z.infer<typeof CostKind>;

export const CostLine = z.object({
  id,
  clinId: id,
  kind: CostKind,
  title: text(200),
  company: text(160).default(""),
  similarlySituated: z.boolean().default(false),
  /** Cost to you in each period, before your markups. */
  amounts: perPeriod,
  /** Raise with the escalation rate each contract year. Off when the amounts already include price growth. */
  escalate: z.boolean().default(false),
  /** The Government told every offeror to use this exact amount, so nothing is added to it. */
  fixedByGovernment: z.boolean().default(false),
  trip: Trip.nullable().default(null),
  /** The pipeline quote this came from, so it is never added twice. */
  quoteId: z.string().max(60).nullable().default(null),
  basis: text(4000).default(""),
});
export type CostLine = z.infer<typeof CostLine>;

export const IndirectRates = z.object({
  setId: z.string().nullable(),
  name: text(160),
  origin: z.enum(["placeholder", "estimate", "approved"]),
  fringe: share,
  overheadCompany: share,
  overheadGovernment: share,
  ga: share,
  /** total_cost: G&A on every cost. value_added: G&A on everything except materials and subcontracts. */
  gaBase: z.enum(["total_cost", "value_added"]),
  /** Material and subcontract handling. */
  handling: share,
  /** Payroll taxes, workers' compensation and paid leave on covered workers, on top of their health and welfare dollars. */
  coveredPayroll: share,
});
export type IndirectRates = z.infer<typeof IndirectRates>;

export const Quote = z.object({ doc: text(300), page: text(40), quote: text(1200), verified: z.boolean() });
export type Quote = z.infer<typeof Quote>;

export const Requirement = z.object({
  id,
  text: text(600),
  status: z.enum(["open", "done", "not_applicable"]),
  source: Quote.nullable(),
});
export type Requirement = z.infer<typeof Requirement>;

export const ClauseHit = z.object({ key: z.string().max(60), source: Quote });
export type ClauseHit = z.infer<typeof ClauseHit>;

/** A target price from outside the cost build: typed in, or returned by the Price to Win add-on. */
export const Target = z.object({
  amount: amount.nullable(),
  low: amount.nullable(),
  high: amount.nullable(),
  origin: z.enum(["typed", "ptw"]),
  note: text(1000).default(""),
  asOf: z.string().max(40).nullable(),
  url: z.string().max(600).nullable(),
});
export type Target = z.infer<typeof Target>;

export const Bid = z.object({
  schema: z.literal(1),
  basics: z.object({
    title: text(300),
    solicitation: text(80),
    agency: text(200),
    dueDate: z.string().max(10).nullable(),
    startDate: z.string().max(10).nullable(),
    /** firm is an offer. rough is a non-binding estimate with a range (a ROM). */
    kind: z.enum(["firm", "rough"]),
    roughSpread: share,
    role: z.enum(["prime", "sub"]),
    competed: z.boolean(),
    department: z.enum(["defense", "civilian"]),
    evaluation: z.enum(["unknown", "lowest_price", "tradeoff", "price_only"]),
    setAside: z.enum(["none", "small", "8a", "hubzone", "sdvosb", "wosb"]),
    work: z.enum(["services", "supplies", "construction", "trade", "research"]),
    state: z.string().max(2).nullable(),
    naics: z.string().max(6),
    statedBudget: amount.nullable(),
  }),
  periods: z.array(Period).min(1).max(15),
  clins: z.array(Clin).min(1).max(60),
  labor: z.array(LaborLine).max(300),
  costs: z.array(CostLine).max(300),
  rates: IndirectRates,
  terms: z.object({
    /** Yearly pay growth. */
    escalation: share,
    /** Hours one full-time person bills in a year, after holidays and leave. */
    hoursPerYear: z.number().positive().max(2600),
    profitLabor: share,
    profitSubs: share,
    profitCosts: share,
  }),
  target: Target.nullable(),
  requirements: z.array(Requirement).max(200),
  clauses: z.array(ClauseHit).max(80),
  assumptions: z.array(text(600)).max(60),
});
export type Bid = z.infer<typeof Bid>;

export interface Amounts {
  hours: number;
  /** Pay to your own employees. */
  pay: number;
  fringe: number;
  overhead: number;
  /** Subcontractors, by the hour or fixed price. */
  subs: number;
  travel: number;
  materials: number;
  other: number;
  handling: number;
  ga: number;
  cost: number;
  profit: number;
  price: number;
}
export type AmountKey = keyof Amounts;

export interface LineCell extends Amounts {
  /** Pay growth applied in this period. */
  growth: number;
  /** Price per hour, rounded to the cent. Null for lines without hours. */
  rate: number | null;
}

export interface LineResult {
  id: string;
  kind: "labor" | "cost";
  clinId: string;
  title: string;
  periods: Record<string, LineCell>;
  total: Amounts;
}

export interface Result {
  lines: LineResult[];
  periods: Record<string, Amounts>;
  clins: Record<string, { periods: Record<string, Amounts>; total: Amounts }>;
  total: Amounts;
  /** Labor price divided by pay, for your own employees. */
  wrap: number | null;
  /** Profit as a share of cost. */
  profitRate: number;
}
