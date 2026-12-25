import { newId } from "../engine/new-bid";
import { daysLeft, dueAt, takesOffers } from "./notices";
import { QUESTIONS } from "./decide";
import type { BidLink, Opportunity, SavedOpportunity, Stage, Task } from "./types";

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const today = (now = Date.now()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const shift = (day: string, by: number) => iso(Date.parse(`${day}T12:00:00Z`) + by * DAY);
const holidays = new Map<number, Set<string>>();
/** Days the Government is closed: the eleven federal holidays, moved to Friday or Monday when they land on a weekend. */
export function federalHolidays(year: number): Set<string> {
  const have = holidays.get(year);
  if (have) return have;
  const at = (m: number, d: number) => iso(Date.UTC(year, m - 1, d, 12));
  const nth = (m: number, weekday: number, n: number) => at(m, 1 + ((weekday - dayOf(at(m, 1)) + 7) % 7) + 7 * (n - 1));
  const lastMonday = at(5, 31 - ((dayOf(at(5, 31)) + 6) % 7));
  const fixed = [at(1, 1), at(6, 19), at(7, 4), at(11, 11), at(12, 25), iso(Date.UTC(year + 1, 0, 1, 12))].map((d) => (dayOf(d) === 6 ? shift(d, -1) : dayOf(d) === 0 ? shift(d, 1) : d));
  const set = new Set([...fixed, nth(1, 1, 3), nth(2, 1, 3), lastMonday, nth(9, 1, 1), nth(10, 1, 2), nth(11, 4, 4)]);
  holidays.set(year, set);
  return set;
}
export const isWorkday = (day: string) => dayOf(day) !== 0 && dayOf(day) !== 6 && !federalHolidays(Number(day.slice(0, 4))).has(day);
/** The same day, or the working day before it. */
const workday = (day: string) => {
  let d = day;
  while (!isWorkday(d)) d = shift(d, -1);
  return d;
};

/** Steps worked back from the due date over the working days that are left, starting today. A short deadline squeezes them together. */
export function planFrom(due: string, now = Date.now()): Task[] {
  const first = today(now);
  const last = due.slice(0, 10);
  const days = [first];
  if (/^\d{4}-\d{2}-\d{2}$/.test(last)) for (let d = shift(first, 1); d < last && days.length < 400; d = shift(d, 1)) if (isWorkday(d)) days.push(d);
  const at = (share: number) => (dueAt(due) === null ? null : days[Math.round((days.length - 1) * share)]);
  const task = (title: string, day: string | null): Task => ({ id: newId("t"), title, due: day, done: false });
  return [
    task("Download the files from SAM.gov and read them", at(0.05)),
    task("Send your questions to the contracting officer. The solicitation has its own cutoff", at(0.2)),
    task("Ask suppliers and subcontractors for quotes", at(0.25)),
    task("Get the quotes back", at(0.6)),
    task("Finish the price", at(0.75)),
    task("Have someone who didn't write it read the whole offer", at(0.9)),
    // Upload sites fail and files get rejected, so plan for the working day before.
    task("Send it a day early", at(1)),
  ];
}
/** Moves the open steps when the due date moves. Steps someone added or finished stay as they are. */
export function replan(tasks: Task[], due: string, now = Date.now()): Task[] {
  const dates = new Map(planFrom(due, now).map((t) => [t.title, t.due]));
  return tasks.map((t) => (t.done || !dates.has(t.title) ? t : { ...t, due: dates.get(t.title)! }));
}
/** Steps for work that hasn't been put out for bid yet: a running contract, or a notice asking for input. */
export function planEarly(end: string, now = Date.now()): Task[] {
  const t = Date.parse(`${end}T12:00:00Z`);
  const before = (months: number) => (Number.isNaN(t) ? null : [workday(iso(t - months * 30.44 * DAY)), today(now)].sort()[1]);
  const task = (title: string, due: string | null): Task => ({ id: newId("t"), title, due, done: false });
  return [task("Introduce your company to the office's small business specialist", before(10)), task("Look for a partner who has done this work", before(8)), task("Watch for market research and answer it", before(7)), task("Expect the new solicitation around now", before(4))];
}

/** The stage people see. Once the linked bid is out the door, the bid is the truth. */
export const stageOf = (o: Opportunity, bid: BidLink | null): Stage => (bid && (bid.status === "submitted" || bid.status === "won" || bid.status === "lost") ? bid.status : o.stage);
export const isActive = (s: Stage) => s === "watching" || s === "bidding";

export interface Step {
  text: string;
  /** Section of the opportunity page that does it. */
  where: "decide" | "plan" | "quotes" | "price" | "facts" | "none";
  urgent: boolean;
}

/** The one thing to do next. Written so a person with ten minutes knows where to spend them. */
export function nextStep(s: SavedOpportunity, now = Date.now()): Step {
  const { doc: o, bid } = s;
  const stage = stageOf(o, bid);
  if (stage === "submitted") return { text: "Waiting for the award. Mark it won or lost when you hear", where: "price", urgent: false };
  if (stage === "won") return { text: "Won", where: "none", urgent: false };
  if (stage === "lost") return { text: "Lost. Ask for a debriefing within three days of the notice", where: "none", urgent: false };
  if (stage === "passed") return { text: "Passed on", where: "none", urgent: false };
  const days = daysLeft(o.facts.due, now);
  const offers = takesOffers(o.facts.kind);
  if (days !== null && days < 0 && offers) return { text: "The due date has passed. Mark it submitted or passed on", where: "decide", urgent: true };
  const soon = days !== null && days <= 5 && offers;
  const day = today(now);
  const late = o.tasks.filter((t) => !t.done && t.due && t.due < day).sort((a, b) => (a.due! < b.due! ? -1 : 1));
  if (stage === "watching") {
    const left = QUESTIONS.filter((q) => !o.answers[q.id]).length;
    if (o.source === "award" || !offers) {
      const next = o.tasks.filter((t) => !t.done).sort((a, b) => ((a.due ?? "9") < (b.due ?? "9") ? -1 : 1))[0];
      if (o.facts.kind === "sources" && days !== null && days >= 0) return { text: "Answer their market research", where: "facts", urgent: days <= 5 };
      return next ? { text: next.title, where: "plan", urgent: Boolean(next.due && next.due < day) } : { text: "Watch for the solicitation", where: "facts", urgent: false };
    }
    return left > 3 ? { text: "Answer a few questions to decide if it's worth bidding", where: "decide", urgent: soon } : { text: "Decide: bid or pass", where: "decide", urgent: soon };
  }
  const back = o.quotes.filter((q) => q.status === "asked" && q.dueBack && q.dueBack < day);
  if (back.length) return { text: `Chase the quote from ${back[0].company || "your supplier"}`, where: "quotes", urgent: true };
  if (bid?.status === "approved") return { text: "The price is approved. Send the offer", where: "price", urgent: soon };
  if (late.length) return { text: late[0].title, where: "plan", urgent: true };
  const due = o.tasks.filter((t) => !t.done && t.due && t.due <= iso(Date.parse(`${day}T12:00:00Z`) + 2 * DAY)).sort((a, b) => (a.due! < b.due! ? -1 : 1))[0];
  if (due) return { text: due.title, where: "plan", urgent: soon };
  if (!bid) return { text: "Start the price", where: "price", urgent: soon };
  return { text: "Finish the price", where: "price", urgent: soon };
}

/** Most pressing first: what is urgent, then what is due soonest. */
export function byUrgency(list: SavedOpportunity[], now = Date.now()): SavedOpportunity[] {
  const key = (s: SavedOpportunity) => (dueAt(s.doc.facts.due) ?? Number.MAX_SAFE_INTEGER) - (nextStep(s, now).urgent ? 30 * DAY : 0);
  return [...list].sort((a, b) => key(a) - key(b));
}

/** Records what changed, in words, so a team can see who decided what. */
export function withLog(before: Opportunity | null, after: Opportunity, by: string, at = new Date().toISOString()): Opportunity {
  const what: string[] = [];
  const same = before?.decision?.go === after.decision?.go && before?.decision?.why === after.decision?.why;
  if (!before) what.push(after.source === "award" ? "Started tracking this contract" : "Saved this opportunity");
  else {
    if (!same) what.push(!after.decision ? "Reopened the decision" : `Decided to ${after.decision.go ? "bid" : "pass"}${after.decision.why ? `: ${after.decision.why.slice(0, 160)}` : ""}`);
    else if (before.stage !== after.stage) what.push(`Moved it to ${after.stage === "passed" ? "passed on" : after.stage === "watching" ? "deciding" : after.stage}`);
    if (before.facts.due !== after.facts.due) what.push("Updated the due date from SAM.gov");
    else if (before.facts.posted !== after.facts.posted) what.push("Took the newer version from SAM.gov");
    if (before.holder?.awardId !== after.holder?.awardId) what.push(after.holder ? `Set the current contract: ${after.holder.company}` : "Cleared the current contract");
    for (const q of after.quotes) {
      const old = before.quotes.find((x) => x.id === q.id);
      if (q.status === "chosen" && old?.status !== "chosen") what.push(`Chose the quote from ${q.company || "a supplier"}`);
      else if (q.status === "received" && old && old.status === "asked") what.push(`Got a quote from ${q.company || "a supplier"}`);
    }
  }
  const log = [...what.map((w) => ({ at, by: by.slice(0, 120), what: w.slice(0, 300) })), ...(before?.log ?? [])].slice(0, 200);
  // The decision carries the name of whoever is signed in, not whatever the page sent.
  const decision = same ? (before?.decision ?? null) : after.decision && { ...after.decision, by: by.slice(0, 120), at };
  return { ...after, decision, log };
}

const stamp = (d: string) => d.replace(/-/g, "");
const escape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
/** Calendar files keep lines to 75 bytes, and continue them with a space. */
const fold = (line: string) => {
  const out: string[] = [];
  let part = "";
  for (const c of line) {
    if (new TextEncoder().encode(part + c).length > (out.length ? 74 : 75)) {
      out.push(part);
      part = "";
    }
    part += c;
  }
  return [...out, part].join("\r\n ");
};
/** The plan as a calendar file that Outlook, Google and Apple calendars open. */
export function calendar(o: Opportunity, now = Date.now()): string {
  const at = new Date(now).toISOString().replace(/[-:]|\.\d+/g, "");
  const event = (uid: string, title: string, when: string[], alarm: string) => ["BEGIN:VEVENT", `UID:${uid}@fedprice`, `DTSTAMP:${at}`, ...when, `SUMMARY:${escape(title)}`, `DESCRIPTION:${escape(`${o.facts.title}${o.facts.number ? ` (${o.facts.number})` : ""}`)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:${alarm}`, `DESCRIPTION:${escape(title)}`, "END:VALARM", "END:VEVENT"];
  const next = (d: string) => iso(Date.parse(`${d}T12:00:00Z`) + DAY);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FedPrice//Pipeline//EN", "CALSCALE:GREGORIAN"];
  for (const t of o.tasks) if (t.due && !t.done) lines.push(...event(t.id, t.title, [`DTSTART;VALUE=DATE:${stamp(t.due)}`, `DTEND;VALUE=DATE:${stamp(next(t.due))}`], "-PT15H"));
  const due = dueAt(o.facts.due);
  if (due !== null && takesOffers(o.facts.kind)) {
    const utc = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, "");
    lines.push(...event(`due-${o.facts.noticeId ?? stamp(iso(due))}`, `Offer due: ${o.facts.title}`, o.facts.due.length === 10 ? [`DTSTART;VALUE=DATE:${stamp(o.facts.due)}`, `DTEND;VALUE=DATE:${stamp(next(o.facts.due))}`] : [`DTSTART:${utc(due)}`, `DTEND:${utc(due + 1_800_000)}`], "-P1D"));
  }
  return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
