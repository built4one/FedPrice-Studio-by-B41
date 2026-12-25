import type { Bid } from "../engine/types";
import { industry, SIZE_SOURCE, sizeLimit } from "../reference/naics";
import { daysLeft, takesOffers, type NoticeKind } from "./notices";
import { flat, parseText, starts } from "./phrases";
import { STATUS_LABELS, type Profile, type Status } from "./types";
import { sameSort } from "./work";

interface Rule {
  /** Who can bid, in plain English. */
  name: string;
  needs: Status[] | "small" | "anyone" | "unknown";
  /** One company was already picked. */
  chosen?: boolean;
  bid: Bid["basics"]["setAside"];
}
/** SAM.gov's set-aside codes. */
const RULES: Record<string, Rule> = {
  NONE: { name: "Open to companies of any size", needs: "anyone", bid: "none" },
  "": { name: "No set-aside given", needs: "anyone", bid: "none" },
  SBA: { name: "Small businesses only", needs: "small", bid: "small" },
  SBP: { name: "Part is only for small businesses", needs: "anyone", bid: "none" },
  "8A": { name: "8(a) companies only", needs: ["8a"], bid: "8a" },
  "8AN": { name: "One 8(a) company, already picked", needs: ["8a"], chosen: true, bid: "8a" },
  HZC: { name: "HUBZone companies only", needs: ["hubzone"], bid: "hubzone" },
  HZS: { name: "One HUBZone company, already picked", needs: ["hubzone"], chosen: true, bid: "hubzone" },
  SDVOSBC: { name: "Service-disabled veteran-owned only", needs: ["sdvosb"], bid: "sdvosb" },
  SDVOSBS: { name: "One service-disabled veteran-owned company, already picked", needs: ["sdvosb"], chosen: true, bid: "sdvosb" },
  WOSB: { name: "Women-owned small businesses only", needs: ["wosb", "edwosb"], bid: "wosb" },
  WOSBSS: { name: "One women-owned company, already picked", needs: ["wosb", "edwosb"], chosen: true, bid: "wosb" },
  EDWOSB: { name: "Economically disadvantaged women-owned only", needs: ["edwosb"], bid: "wosb" },
  EDWOSBSS: { name: "One economically disadvantaged women-owned company, already picked", needs: ["edwosb"], chosen: true, bid: "wosb" },
  VSA: { name: "Veteran-owned only", needs: ["vosb", "sdvosb"], bid: "small" },
  VSS: { name: "One veteran-owned company, already picked", needs: ["vosb", "sdvosb"], chosen: true, bid: "small" },
  IEE: { name: "Indian-owned companies only", needs: ["indian"], bid: "none" },
  ISBEE: { name: "Indian-owned small businesses only", needs: ["indian"], bid: "small" },
  BICIV: { name: "Indian-owned companies only", needs: ["indian"], bid: "none" },
  ESB: { name: "Very small businesses only", needs: "small", bid: "small" },
  LAS: { name: "Local companies only", needs: "unknown", bid: "none" },
};
export const setAsideRule = (code: string, name = ""): Rule => RULES[code.toUpperCase()] ?? { name: name || code, needs: "unknown", bid: "none" };

export interface Reason {
  /** good helps, bad hurts, stop means you can't be the prime, ask means nobody has said yet. */
  level: "good" | "bad" | "stop" | "ask";
  text: string;
}

/** Whether the company counts as small in this industry. Uses the SBA limit when the company gave its size. */
export function isSmall(p: Profile, naics: string): { answer: "yes" | "no" | "unsure"; why: string } {
  const i = industry(naics);
  if (i) {
    const [have, limit] = i.receipts !== null ? [p.receipts, i.receipts] : [p.employees, i.employees];
    if (have !== null && limit !== null) {
      const small = have <= limit;
      const note = i.exception ? " Some work under this code has a different limit, so check the notice." : "";
      return { answer: small ? "yes" : "no", why: `${small ? "You are under" : "You are over"} the small business limit for ${i.code}, ${sizeLimit(i)} (${SIZE_SOURCE}).${note}` };
    }
    if (p.small !== "yes") return { answer: p.small, why: p.small === "no" ? "You said your company is not small." : `The small business limit for ${i.code} is ${sizeLimit(i)}.` };
    return { answer: "yes", why: `You said your company is small. The limit for ${i.code} is ${sizeLimit(i)}.` };
  }
  return { answer: p.small, why: p.small === "yes" ? "You said your company is small." : p.small === "no" ? "You said your company is not small." : "It depends on your size." };
}

const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}` : (xs[0] ?? ""));

/** Can this company bid as the prime? */
export function eligible(p: Profile, f: { setAside: string; setAsideName?: string; naics: string; description?: string }): Reason {
  const r = setAsideRule(f.setAside, f.setAsideName);
  // Half of all notices leave the set-aside blank, and some of those are set-asides all the same.
  if (f.setAside === "") return { level: "ask", text: /total small[- ]business set[- ]aside|100 ?(?:%|percent) (?:total )?(?:small business )?set[- ]aside|set[- ]aside (?:100 ?% )?for small business/i.test(f.description ?? "") ? "SAM.gov lists no set-aside, but the text mentions one for small businesses. Check the solicitation" : "SAM.gov lists no set-aside. That usually means anyone can bid, but check the solicitation" };
  if (r.needs === "anyone") return { level: "good", text: r.name };
  if (r.needs === "unknown") return { level: "ask", text: `Limited to: ${r.name}. Check whether you count` };
  const small = isSmall(p, f.naics);
  if (r.needs === "small") return small.answer === "yes" ? { level: "good", text: `Only for small businesses, and you are one. ${small.why}` } : small.answer === "no" ? { level: "stop", text: `Only for small businesses. ${small.why}` } : { level: "ask", text: `Only for small businesses. ${small.why}` };
  const needs = r.needs;
  const names = list(needs.map((s) => STATUS_LABELS[s]));
  if (!needs.some((s) => p.statuses.includes(s))) return p.statuses.length || p.small !== "unsure" ? { level: "stop", text: `Only for ${names} companies, and that isn't in your company profile` } : { level: "ask", text: `Only for ${names} companies` };
  if (r.chosen) return { level: "bad", text: `You have the right status, but ${r.name.charAt(0).toLowerCase()}${r.name.slice(1)}` };
  if (small.answer === "no" && f.setAside !== "IEE" && f.setAside.toUpperCase() !== "BICIV") return { level: "stop", text: `Only for ${names} companies that are also small. ${small.why}` };
  return { level: "good", text: `Only for ${names} companies, and you are one` };
}

export interface Fit {
  /** 0 to 100, used to sort. People see the reasons, not the number. */
  score: number;
  label: "Strong fit" | "Possible fit" | "Long shot" | "You can't bid as the prime" | "Not rated";
  reasons: Reason[];
}
export interface FitInput {
  setAside: string;
  setAsideName?: string;
  naics: string;
  state: string;
  kind: NoticeKind | null;
  due: string;
  sole: boolean;
  description?: string;
  title?: string;
}

/** The kinds of work on the company's list that the title names. */
export function offersIn(p: Profile, title: string, naics: string): string[] {
  if (!p.offers.length || !title) return [];
  const t = flat(title);
  return p.offers.filter((o) => sameSort(o, naics) && parseText(o).groups.every((g) => starts(t, g)));
}

export const hasProfile = (p: Profile) => p.offers.length > 0 || p.naics.length > 0 || p.small !== "unsure" || p.statuses.length > 0 || p.receipts !== null || p.employees !== null;

/** How well a notice suits a company, with every reason stated. No chance of winning is claimed, because nothing public can tell you that. */
export function fit(p: Profile, n: FitInput, now = Date.now()): Fit {
  const reasons: Reason[] = [];
  let score = 50;
  const e = eligible(p, n);
  reasons.push(e);
  if (e.level === "good") score += n.setAside && n.setAside !== "NONE" ? 15 : 0;
  const named = offersIn(p, n.title ?? "", n.naics);
  if (named.length) {
    score += 20;
    reasons.push({ level: "good", text: `The title names work you do: ${named.slice(0, 3).join(", ")}` });
  }
  if (p.naics.length) {
    if (n.naics && p.naics.some((c) => n.naics.startsWith(c))) {
      score += 25;
      reasons.push({ level: "good", text: `Your industry, ${n.naics}${industry(n.naics) ? ` ${industry(n.naics)!.name}` : ""}` });
    } else if (n.naics && p.naics.some((c) => c.slice(0, 4) === n.naics.slice(0, 4))) {
      score += 10;
      reasons.push({ level: "good", text: `Close to your industry: ${n.naics}${industry(n.naics) ? ` ${industry(n.naics)!.name}` : ""}` });
    } else {
      // Offices often file work under a neighboring code, so the title says more than the number.
      score -= named.length ? 5 : 20;
      reasons.push({ level: "bad", text: n.naics ? `Outside the industries you listed: ${n.naics}${industry(n.naics) ? ` ${industry(n.naics)!.name}` : ""}` : "The notice gives no industry code" });
    }
  }
  if (p.states.length && n.state) {
    const near = p.states.includes(n.state);
    score += near ? 8 : -12;
    reasons.push({ level: near ? "good" : "bad", text: near ? `The work is in ${n.state}` : `The work is in ${n.state}, outside the states you listed` });
  }
  const days = daysLeft(n.due, now);
  if (takesOffers(n.kind) && days !== null) {
    if (days < 0) {
      score = 0;
      reasons.push({ level: "stop", text: "The due date has passed" });
    } else if (days < 5) {
      score -= 15;
      reasons.push({ level: "bad", text: `Only ${days === 0 ? "hours" : days === 1 ? "1 day" : `${days} days`} left to write an offer` });
    } else if (days >= 14) reasons.push({ level: "good", text: `${days} days to write an offer` });
  }
  if (n.sole) {
    score -= 30;
    reasons.push({ level: "bad", text: "The notice reads like they plan to buy from one company. Open it to see the wording" });
  }
  if (reasons.some((r) => r.level === "stop")) return { score: Math.min(score, 10), label: "You can't bid as the prime", reasons };
  if (!hasProfile(p)) return { score, label: "Not rated", reasons };
  score = Math.max(0, Math.min(100, score));
  return { score, label: score >= 75 ? "Strong fit" : score >= 45 ? "Possible fit" : "Long shot", reasons };
}
