import { z } from "zod";

const text = (max: number) => z.string().max(max).default("");
const id = z.string().min(1).max(60);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null);
const money = z.number().finite().min(0).max(1e12);

export const Status = z.enum(["8a", "hubzone", "sdvosb", "vosb", "wosb", "edwosb", "indian"]);
export type Status = z.infer<typeof Status>;
export const STATUS_LABELS: Record<Status, string> = { "8a": "8(a)", hubzone: "HUBZone", sdvosb: "Service-disabled veteran-owned", vosb: "Veteran-owned", wosb: "Women-owned", edwosb: "Economically disadvantaged women-owned", indian: "Indian-owned" };

/** What the search needs to know about a company. Everything is optional. */
export const Profile = z.object({
  /** Signs quote requests for people without an account. Members use their own name and workspace. */
  person: text(120),
  company: text(160),
  /** Words that describe the work, used as the starting search. */
  words: text(300),
  /** The company's website, and the kinds of work a person confirmed from it. These choose the shortlist. */
  site: text(200),
  offers: z.array(z.string().min(2).max(60)).max(24).default([]),
  naics: z.array(z.string().regex(/^\d{2,6}$/)).max(40).default([]),
  small: z.enum(["yes", "no", "unsure"]).default("unsure"),
  /** Average yearly receipts and head count, to check each industry's own size limit. */
  receipts: money.nullable().default(null),
  employees: z.number().int().min(0).max(5_000_000).nullable().default(null),
  statuses: z.array(Status).max(7).default([]),
  /** Where the company works. Empty means anywhere. */
  states: z.array(z.string().length(2)).max(60).default([]),
  searches: z.array(z.object({ id, name: z.string().min(1).max(80), query: z.string().max(600), seen: text(20) })).max(30).default([]),
});
export type Profile = z.infer<typeof Profile>;
export const emptyProfile = (): Profile => Profile.parse({});

export const Partner = z.object({
  company: z.string().min(1).max(160),
  contact: text(120),
  email: text(160),
  phone: text(40),
  /** What they sell or do. */
  does: text(400),
  small: z.enum(["yes", "no", "unsure"]).default("unsure"),
  statuses: z.array(Status).max(7).default([]),
  uei: text(12),
  cage: text(5),
  terms: text(120),
  notes: text(4000),
});
export type Partner = z.infer<typeof Partner>;

export const QuoteRow = z.object({
  id,
  partnerId: z.string().max(60).nullable().default(null),
  company: text(160),
  email: text(160),
  kind: z.enum(["material", "equipment", "software", "subcontract", "other"]).default("material"),
  /** What you need them to price. */
  what: text(2000),
  quantity: z.number().finite().min(0).max(1e9).default(1),
  unit: text(30),
  unitPrice: money.default(0),
  /** Shipping, packing, testing: one amount for the whole order. */
  extra: money.default(0),
  /** How often the amount is paid: once, or in every year of the contract. */
  every: z.enum(["once", "year"]).default("once"),
  leadDays: z.number().int().min(0).max(3650).nullable().default(null),
  /** Country the product is made in, for Buy American and trade agreement rules. */
  origin: text(60),
  validUntil: day,
  dueBack: day,
  status: z.enum(["asked", "received", "chosen", "declined"]).default("asked"),
  askedOn: day,
  notes: text(2000),
});
export type QuoteRow = z.infer<typeof QuoteRow>;

export const ANSWERS = ["yes", "partly", "no"] as const;
export const Answer = z.enum(ANSWERS);
export type Answer = z.infer<typeof Answer>;

export const Task = z.object({ id, title: z.string().max(200), due: day, done: z.boolean().default(false) });
export type Task = z.infer<typeof Task>;

export const STAGES = ["watching", "bidding", "submitted", "won", "lost", "passed"] as const;
export const Stage = z.enum(STAGES);
export type Stage = z.infer<typeof Stage>;
export const STAGE_NAMES: Record<Stage, string> = { watching: "Deciding", bidding: "Bidding", submitted: "Submitted", won: "Won", lost: "Lost", passed: "Passed on" };

/** The notice as it was when it was saved. A newer version on SAM.gov is compared with this, never written over it. */
export const Facts = z.object({
  noticeId: z.string().max(40).nullable().default(null),
  title: z.string().max(400),
  number: text(80),
  agency: text(200),
  office: text(200),
  kind: z.enum(["solicitation", "combined", "presolicitation", "sources", "special"]).nullable().default(null),
  setAside: text(12),
  setAsideName: text(200),
  due: text(40),
  posted: text(20),
  naics: text(6),
  psc: text(6),
  city: text(80),
  state: text(2),
  link: text(400),
  description: text(20_000),
  contacts: z.array(z.object({ name: text(120), email: text(160), phone: text(40) })).max(4).default([]),
  sole: z.boolean().default(false),
});
export type Facts = z.infer<typeof Facts>;

/** Who does the work now, chosen by a person from public award records. */
export const Holder = z.object({ company: text(200), awardId: text(160), number: text(80), amount: money.default(0), start: text(10), end: text(10), about: text(500) });
export type Holder = z.infer<typeof Holder>;

export const Opportunity = z.object({
  schema: z.literal(1).default(1),
  source: z.enum(["sam", "award", "typed"]),
  facts: Facts,
  stage: Stage.default("watching"),
  /** What a person thinks the work is worth. Never filled in by a guess. */
  worth: money.nullable().default(null),
  lead: text(120),
  holder: Holder.nullable().default(null),
  answers: z.partialRecord(z.string().max(30), Answer).default({}),
  decision: z.object({ go: z.boolean(), why: text(1000), by: text(120), at: text(30) }).nullable().default(null),
  tasks: z.array(Task).max(60).default([]),
  quotes: z.array(QuoteRow).max(60).default([]),
  notes: text(20_000),
  log: z.array(z.object({ at: z.string().max(30), by: text(120), what: z.string().max(300) })).max(200).default([]),
});
export type Opportunity = z.infer<typeof Opportunity>;

/** The linked bid, as the pipeline shows it. */
export interface BidLink {
  id: string;
  status: "draft" | "approved" | "submitted" | "won" | "lost";
  total: number;
}
export interface Saved<T> {
  id: string;
  rev: number;
  doc: T;
  updatedAt: string;
}
export interface SavedOpportunity extends Saved<Opportunity> {
  bid: BidLink | null;
}
