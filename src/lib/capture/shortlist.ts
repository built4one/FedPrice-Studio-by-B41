import { eligible, fit, type Fit } from "./fit";
import { daysLeft, takesOffers } from "./notices";
import { parseText, starts } from "./phrases";
import { closed, homeIndustries, match, mentions, type Index, type Listed } from "./search";
import type { Profile } from "./types";
import { sameSort } from "./work";

/** Open notices whose title names this kind of work. */
export function openFor(index: Index, offer: string): number {
  const { groups } = parseText(offer);
  return groups.length ? index.all.reduce((t, n) => t + (!closed(n) && takesOffers(n.kind) && sameSort(offer, n.naics) && groups.every((g) => starts(n.head, g)) ? 1 : 0), 0) : 0;
}
/** Industry codes for a site that doesn't list its own: the usual ones for its main kinds of work. */
export function codesFor(offers: Array<{ codes: string[] }>, max = 6): string[] {
  const score = new Map<string, number>();
  offers.slice(0, 8).forEach((o, i) => o.codes.slice(0, 2).forEach((c, k) => score.set(c, (score.get(c) ?? 0) + 1 / (1 + i * 0.3 + k))));
  return [...score].sort((a, b) => b[1] - a[1]).slice(0, max).map(([c]) => c);
}

export interface Pick {
  n: Listed;
  fit: Fit;
  /** Which of the company's kinds of work it matched. Empty when only the industry code did. */
  offers: string[];
}
export interface Shortlist {
  /** Taking offers, with time left to write one. */
  now: Pick[];
  /** Early notices, where answering can shape what comes later. */
  early: Pick[];
  /** Matching notices left out because the company can't bid them as the prime. */
  /** How many fit before the list was cut to the closest ones. */
  total: { now: number; early: number };
  barred: number;
  /** Left out because they close within three days or one company was already picked. */
  late: number;
}

/** Notices worth a look for one company: work it does, that it may bid on, with time to answer. */
export function shortlist(index: Index, p: Profile, now = Date.now(), max = 40): Shortlist {
  const offers = p.offers.map((text) => ({ text, groups: parseText(text).groups })).filter((o) => o.groups.length).map((o) => ({ ...o, home: homeIndustries(index.all, o.groups) }));
  const out: Array<Pick & { rank: number }> = [];
  let barred = 0;
  let late = 0;
  index.all.forEach((n, i) => {
    if (closed(n)) return;
    const open = takesOffers(n.kind);
    if (!open && n.kind !== "sources" && n.kind !== "presolicitation") return;
    const four = n.naics.slice(0, 4);
    const mine = p.naics.some((c) => n.naics !== "" && n.naics.startsWith(c));
    const near = mine || p.naics.some((c) => c.slice(0, 4) === four && four !== "");
    const matched: string[] = [];
    let best = 0;
    for (const o of offers) {
      if (!sameSort(o.text, n.naics)) continue;
      const m = match(n, o.groups);
      const home = near || o.home.has(four);
      const s = m.score && !m.soft ? 40 : m.score && home ? 18 : home && mine && index.words && mentions(n, index.words[i], o.groups) ? 8 : 0;
      if (s) matched.push(o.text);
      best = Math.max(best, s);
    }
    if (!best && !mine) return;
    if (eligible(p, n).level === "stop") return void barred++;
    const days = daysLeft(n.due, now);
    if (n.sole || (days !== null && days < 3)) return void late++;
    const f = fit(p, n, now);
    if (f.label === "You can't bid as the prime") return void barred++;
    if (f.label === "Long shot" && best < 40) return;
    out.push({ n, fit: f, offers: matched, rank: f.score + best + Math.min(2, Math.max(0, matched.length - 1)) * 5 });
  });
  out.sort((a, b) => b.rank - a.rank || (a.n.posted < b.n.posted ? 1 : -1));
  const strip = ({ n, fit: f, offers: o }: Pick): Pick => ({ n, fit: f, offers: o });
  const open = out.filter((x) => takesOffers(x.n.kind));
  const early = out.filter((x) => !takesOffers(x.n.kind));
  return { now: open.slice(0, max).map(strip), early: early.slice(0, max).map(strip), total: { now: open.length, early: early.length }, barred, late };
}
