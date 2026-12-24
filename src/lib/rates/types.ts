import { z } from "zod";
import { IndirectRates } from "../engine/types";

export const Account = z.object({
  id: z.string().max(40),
  name: z.string().max(200),
  amount: z.number().finite().min(-1e12).max(1e12),
  bucket: z.enum(["direct_labor", "overhead_labor", "ga_labor", "fringe", "overhead", "ga", "direct_cost", "unallowable", "ignore", "unsorted"]),
  why: z.string().max(300),
  rule: z.string().max(80).nullable(),
});

/** A saved set of rates. accounts holds the books it came from, so anyone can see and redo the arithmetic. */
export const RateSet = z.object({
  method: z.enum(["books", "questions", "typed"]),
  accounts: z.array(Account).max(600),
  rates: IndirectRates,
  notes: z.string().max(4000).default(""),
});
export type RateSet = z.infer<typeof RateSet>;

export interface SavedRateSet {
  id: string;
  name: string;
  rev: number;
  updatedAt: string;
  data: RateSet;
}
