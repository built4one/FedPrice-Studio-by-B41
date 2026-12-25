import { likeness } from "./awards";
import { setAsideRule } from "./fit";
import { dueAt, dueText, KINDS, takesOffers, type Notice, type NoticeDetail } from "./notices";
import type { Index } from "./search";
import type { Facts, Opportunity } from "./types";

export interface Change {
  what: string;
  from: string;
  to: string;
  /** Changes the dates or who can bid, so it can't wait. */
  big: boolean;
}
export interface Update {
  notice: Notice;
  changes: Change[];
}

const plain = (s: string) => s.replace(/[^A-Za-z0-9]/g, "").toUpperCase();

/** The version of a saved notice that SAM.gov lists now. An amendment gets a new id, so the solicitation number is tried too. */
export function current(index: Index, f: Facts): Notice | null {
  const byId = index.all.find((n) => n.id === f.noticeId);
  const number = plain(f.number);
  const same = number.length >= 8 && /\d{3}/.test(number) ? index.all.filter((n) => plain(n.number) === number && n.office === f.office && n.due !== "closed") : [];
  return same.sort((a, b) => (a.posted < b.posted ? 1 : -1))[0] ?? (byId?.due === "closed" ? null : (byId ?? null));
}

/** What SAM.gov changed since the notice was saved, or null when nothing did. */
export function changed(index: Index, f: Facts): Update | null {
  if (!f.noticeId && !f.number) return null;
  const n = current(index, f);
  if (!n || n.posted <= f.posted) return null;
  const changes: Change[] = [];
  const add = (what: string, from: string, to: string, big: boolean) => from !== to && changes.push({ what, from, to, big });
  if (f.kind && f.kind !== n.kind && !(takesOffers(f.kind) && takesOffers(n.kind))) add("Stage", KINDS[f.kind].name, KINDS[n.kind].name, true);
  add("Due", dueText(f.due), dueText(n.due), true);
  if (f.setAside !== n.setAside) add("Who can bid", setAsideRule(f.setAside, f.setAsideName).name, setAsideRule(n.setAside, index.setAsides[n.setAside]).name, true);
  add("Industry code", f.naics || "None", n.naics || "None", false);
  if (!changes.length) changes.push({ what: "New version posted", from: f.posted.slice(0, 10), to: n.posted.slice(0, 10), big: false });
  return { notice: n, changes };
}

/** A saved notice that should still be open but isn't on SAM.gov's list any more. */
export const gone = (index: Index, f: Facts, now = Date.now()): boolean => Boolean(f.noticeId) && (dueAt(f.due) ?? 0) > now + 86_400_000 && !current(index, f);

/** Open notices that may be the replacement for a contract someone is tracking. A person confirms it. */
export function followOns(index: Index, o: Opportunity, max = 3): Notice[] {
  const h = o.holder;
  if (!h || o.facts.noticeId) return [];
  const old = h.number.toLowerCase().replace(/[^a-z0-9]/g, "");
  const about = h.about || o.facts.title;
  return index.all
    .map((n, i) => {
      if (n.due === "closed") return { n, score: 0 };
      const named = old.length >= 10 && (n.head.includes(old) || n.lead.includes(old) || Boolean(index.words?.[i].includes(old)));
      const near = n.agency === o.facts.agency && n.naics !== "" && n.naics === o.facts.naics;
      const like = near ? Math.max(likeness(about, `${n.title} ${n.preview}`), likeness(n.title, about)) : 0;
      const place = o.facts.state && n.state ? (o.facts.state === n.state ? 0.15 : -0.25) : 0;
      return { n, score: named ? 2 : like >= 0.5 ? like + place + (n.office === o.facts.office ? 0.15 : 0) : 0 };
    })
    .filter((x) => x.score >= 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.n);
}

export const factsFrom = (d: NoticeDetail): Facts => ({ noticeId: d.id, title: d.title.slice(0, 400), number: d.number.slice(0, 80), agency: d.agency.slice(0, 200), office: d.office.slice(0, 200), kind: d.kind, setAside: d.setAside.slice(0, 12), setAsideName: d.setAsideName.slice(0, 200), due: d.due.slice(0, 40), posted: d.posted.slice(0, 20), naics: d.naics.slice(0, 6), psc: d.psc.slice(0, 6), city: d.city.slice(0, 80), state: d.state, link: d.link.slice(0, 400), description: d.description.slice(0, 20_000), contacts: d.contacts, sole: d.sole });
