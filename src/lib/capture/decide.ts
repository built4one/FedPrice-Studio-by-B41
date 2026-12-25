import { eligible, isSmall, type Reason } from "./fit";
import { daysLeft, takesOffers } from "./notices";
import { industry } from "../reference/naics";
import type { Answer, Opportunity, Profile } from "./types";

export interface Question {
  id: string;
  text: string;
  /** What a "yes" looks like, so two people answer the same way. */
  hint: string;
  weight: number;
}
/** What experienced capture leads ask before they spend money on a proposal. */
export const QUESTIONS: Question[] = [
  { id: "done", text: "Have you done work like this that you can point to?", hint: "Same kind of work, close in size, in the last few years.", weight: 3 },
  { id: "deliver", text: "Can you get the people or products in time?", hint: "Named people, or a supplier who has told you a price and a date.", weight: 3 },
  { id: "musts", text: "Do you meet every must-have?", hint: "Clearances, licenses, certifications, bonding, past contracts of a set size.", weight: 3 },
  { id: "know", text: "Does this office know you?", hint: "You have worked for them, met them, or answered their market research.", weight: 2 },
  { id: "beat", text: "Is there room to beat whoever has it now?", hint: "It is new work, you hold it already, or you know why they would switch.", weight: 2 },
  { id: "money", text: "Can you make money at a price they would accept?", hint: "Look at what they paid before. If you aren't sure, start the price.", weight: 2 },
  { id: "time", text: "Do you have the time to write a good offer?", hint: "Somebody can own it until the due date.", weight: 2 },
];
const VALUE: Record<Answer, number> = { yes: 1, partly: 0.5, no: 0 };

export interface Verdict {
  /** go and pass are leanings from the answers. The person decides. */
  lean: "blocked" | "go" | "close" | "pass" | "early";
  title: string;
  detail: string;
  answered: number;
  /** Share of the weighted answers in favor, or null before there are enough. */
  share: number | null;
  facts: Reason[];
}

/** What public facts already say about a saved opportunity. */
export function knownFacts(o: Opportunity, p: Profile, now = Date.now()): Reason[] {
  const f = o.facts;
  const out: Reason[] = [];
  if (o.source !== "award") out.push(eligible(p, f));
  else out.push({ level: "ask", text: "The new solicitation isn't out, so nobody knows yet who will be allowed to bid" });
  const days = daysLeft(f.due, now);
  if (days !== null && takesOffers(f.kind)) out.push(days < 0 ? { level: "stop", text: "The due date has passed" } : { level: days < 5 ? "bad" : "good", text: days === 0 ? "Due today" : `${days} day${days === 1 ? "" : "s"} left` });
  const i = industry(f.naics);
  if (i && (f.setAside === "" || f.setAside === "NONE")) {
    const s = isSmall(p, f.naics);
    if (s.answer !== "unsure") out.push({ level: s.answer === "yes" ? "good" : "ask", text: s.answer === "yes" ? `You are small in this industry, which helps if it becomes a set-aside` : `You are not small in this industry, so watch for a set-aside` });
  }
  if (f.sole) out.push({ level: "bad", text: "The notice reads like they plan to buy from one company" });
  return out;
}

export function verdict(o: Opportunity, p: Profile, now = Date.now()): Verdict {
  const facts = knownFacts(o, p, now);
  const given = QUESTIONS.filter((q) => o.answers[q.id]);
  const weight = given.reduce((t, q) => t + q.weight, 0);
  const share = given.length >= 4 ? given.reduce((t, q) => t + q.weight * VALUE[o.answers[q.id]!], 0) / weight : null;
  const base = { answered: given.length, share, facts };
  const stop = facts.find((f) => f.level === "stop");
  if (stop) return { ...base, lean: "blocked", title: "You can't bid this as the prime", detail: `${stop.text}. You could still work under a company that can bid.` };
  if (share === null) return { ...base, lean: "early", title: given.length ? `Answer ${4 - given.length} more to see where this leans` : "Answer these to see where this leans", detail: "Each one takes a few seconds. Skip what you don't know." };
  const must = o.answers.musts === "no" || o.answers.deliver === "no";
  if (must) return { ...base, lean: "pass", title: "Leaning toward passing", detail: o.answers.musts === "no" ? "Missing a must-have usually gets an offer thrown out before anyone reads the price. A partner may fill the gap." : "If you can't deliver it, winning would hurt. A partner may fill the gap." };
  const weak = QUESTIONS.filter((q) => o.answers[q.id] === "no" || o.answers[q.id] === "partly").sort((a, b) => VALUE[o.answers[a.id]!] - VALUE[o.answers[b.id]!] || b.weight - a.weight)[0];
  const work = weak ? ` Weakest spot: ${weak.text.charAt(0).toLowerCase()}${weak.text.slice(1)}` : "";
  if (share >= 0.7) return { ...base, lean: "go", title: "Leaning toward bidding", detail: `Most answers are in your favor.${work}` };
  if (share >= 0.45) return { ...base, lean: "close", title: "Could go either way", detail: `Fix the weak spots or pass.${work}` };
  return { ...base, lean: "pass", title: "Leaning toward passing", detail: `Your time may be better spent on another one.${work}` };
}
