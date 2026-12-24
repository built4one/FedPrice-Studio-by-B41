import { z } from "zod";

/**
 * Price to Win add-on, contract version 1.
 *
 * FedPrice works out what a bid costs you. An add-on can say what price is likely to win. FedPrice asks with a
 * TargetQuestion and the solicitation files, and gets a TargetRange back. Any app that can answer this can be the add-on.
 *
 * Pay, indirect rates, profit and the price itself are never part of the question.
 */
export const TargetQuestion = z.object({
  title: z.string().max(300),
  solicitation: z.string().max(80),
  agency: z.string().max(200),
  naics: z.string().max(6),
  state: z.string().max(2).nullable(),
  setAside: z.enum(["none", "small", "8a", "hubzone", "sdvosb", "wosb"]),
  /** Hours across every period, or null if nothing is staffed yet. */
  hours: z.number().min(0).nullable(),
  /** Travel, materials and other non-labor cost across every period. */
  nonLabor: z.number().min(0).nullable(),
});
export type TargetQuestion = z.infer<typeof TargetQuestion>;

export const TargetRange = z.object({
  version: z.literal(1),
  /** Name of the app that answered. */
  source: z.string().max(120),
  /** Null when there isn't enough evidence for a number. That is an answer, not an error. */
  target: z.number().positive().nullable(),
  low: z.number().positive().nullable(),
  high: z.number().positive().nullable(),
  confidence: z.string().max(60).nullable(),
  summary: z.string().max(1000),
  asOf: z.string().max(40),
  /** Where a person can open the full analysis. */
  url: z.string().max(600).nullable(),
});
export type TargetRange = z.infer<typeof TargetRange>;

export interface QuestionFile {
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export interface PriceToWinProvider {
  name: string;
  ask: (question: TargetQuestion, files: QuestionFile[]) => Promise<TargetRange>;
}

/** Total size the hosted app can pass along in one request. */
export const MAX_QUESTION_BYTES = 4_000_000;
export const QUESTION_FILES = [".pdf", ".docx", ".xlsx", ".zip"];

export function checkQuestionFiles(files: Array<{ name: string; size: number }>): string | null {
  if (!files.length) return "Add the solicitation first. The add-on reads it to find similar contracts.";
  const bad = files.find((f) => !QUESTION_FILES.some((x) => f.name.toLowerCase().endsWith(x)));
  if (bad) return `The add-on reads PDF, Word (.docx), Excel (.xlsx) and ZIP files. Leave out "${bad.name}".`;
  if (files.reduce((t, f) => t + f.size, 0) > MAX_QUESTION_BYTES) return "These files are over 4 MB together. Send only the main solicitation and the statement of work.";
  return null;
}
