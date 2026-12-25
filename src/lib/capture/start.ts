import type { Award } from "./awards";
import { factsFrom } from "./changes";
import type { NoticeDetail } from "./notices";
import { planEarly } from "./plan";
import { Opportunity } from "./types";

export const fromNotice = (d: NoticeDetail): Opportunity => Opportunity.parse({ source: "sam", facts: factsFrom(d) });

const holderFrom = (a: Award) => ({ company: a.company.slice(0, 200), awardId: a.id.slice(0, 160), number: a.number.slice(0, 80), amount: Math.max(0, a.amount), start: a.start, end: a.end, about: a.about.slice(0, 500) });
export const setHolder = (o: Opportunity, a: Award): Opportunity => ({ ...o, holder: holderFrom(a) });

/** A running contract to chase when it ends. Its value is what was paid, so `worth` stays empty for a person to fill in. */
export const fromAward = (a: Award, now = Date.now()): Opportunity =>
  Opportunity.parse({ source: "award", facts: { title: (a.about.split(/(?<=[a-z]{3})[.;]\s/)[0] || `Contract ${a.number}`).slice(0, 160), agency: a.agency, office: a.office, naics: /^\d{6}$/.test(a.naics) ? a.naics : "", state: /^[A-Z]{2}$/.test(a.state) ? a.state : "", description: a.about }, holder: holderFrom(a), tasks: planEarly(a.end, now) });

export const typed = (title: string, number: string, agency: string, due: string): Opportunity => Opportunity.parse({ source: "typed", facts: { title, number, agency, due, kind: "solicitation" } });
