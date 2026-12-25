import "server-only";
import { keyPhrases, keyWords, likeness, type Award, type AwardDetail } from "../capture/awards";
import { UserError } from "./session";

const API = "https://api.usaspending.gov/api/v2";
const FIELDS = ["Award ID", "Recipient Name", "Start Date", "End Date", "Award Amount", "Awarding Agency", "Awarding Sub Agency", "Description", "NAICS", "Place of Performance State Code"];
const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

type Filters = Record<string, unknown>;
interface Row {
  generated_internal_id?: string;
  NAICS?: { code?: string; description?: string } | null;
  [key: string]: unknown;
}

async function ask(filters: Filters, page: number, limit: number, sort: "End Date" | "Start Date", fields = FIELDS): Promise<Row[]> {
  let r: Response;
  try {
    r = await fetch(`${API}/search/spending_by_award/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields, filters, page, limit, sort, order: "desc", subawards: false }), cache: "no-store", signal: AbortSignal.timeout(25_000) });
  } catch {
    throw new UserError("USAspending.gov is slow to answer right now. Try again in a minute.", 502);
  }
  // Asking past the last result is an answer, not a failure: there is nothing there.
  if (r.status === 422 && page > 1) return [];
  if (!r.ok) throw new UserError("USAspending.gov could not answer right now. Try again in a minute.", 502);
  return ((await r.json()) as { results?: Row[] }).results ?? [];
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const sentence = (s: string) => (s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s);
const toAward = (r: Row): Award => ({
  id: text(r.generated_internal_id), number: text(r["Award ID"]), company: text(r["Recipient Name"]) || "Not named", amount: Number(r["Award Amount"]) || 0, start: text(r["Start Date"]).slice(0, 10), end: text(r["End Date"]).slice(0, 10), agency: text(r["Awarding Agency"]), office: /^departmental offices$/i.test(text(r["Awarding Sub Agency"])) ? text(r["Awarding Agency"]) : text(r["Awarding Sub Agency"]),
  about: sentence(text(r.Description)).slice(0, 400), naics: text(r.NAICS?.code), naicsName: sentence(text(r.NAICS?.description)), state: text(r["Place of Performance State Code"]),
});

export interface EndingQuery {
  naics: string[];
  words: string;
  agency: string;
  state: string;
  min: number;
  max: number | null;
  /** Look near the date this many months from now. Work ending much sooner is usually already being bought again. */
  around: number;
  /** A page from an earlier answer, to step through the calendar. */
  page: number | null;
}
export interface Ending {
  awards: Award[];
  page: number;
  /** Whether there are contracts that end before and after the ones shown. */
  earlier: boolean;
  later: boolean;
}

const common = (years: number, now: number): Filters => ({ award_type_codes: ["A", "B", "C", "D"], time_period: [{ start_date: iso(now - years * 365.25 * DAY), end_date: iso(now) }] });

/**
 * Contracts that end around a date, soonest first. USAspending can sort by end date but not filter on it, so this finds the
 * right page of the sorted list. It takes two or three seconds a question and slows down when asked several at once, so the
 * guesses use the dates seen so far and stop at the first page close to the date.
 */
export async function endingSoon(q: EndingQuery, now = Date.now()): Promise<Ending> {
  if (!q.naics.length && q.words.trim().length < 3) throw new UserError("Enter an industry code or a word that describes the work.");
  const filters: Filters = {
    // A contract that is still running nearly always had some action in the last two years.
    ...common(2, now),
    ...(q.naics.length ? { naics_codes: { require: q.naics } } : {}),
    ...(q.words.trim().length >= 3 ? { keywords: [q.words.trim()] } : {}),
    ...(q.agency ? { agencies: [{ type: "awarding", tier: "toptier", name: q.agency }] } : {}),
    ...(q.state ? { place_of_performance_locations: [{ country: "USA", state: q.state }] } : {}),
    award_amounts: [{ lower_bound: q.min, ...(q.max ? { upper_bound: q.max } : {}) }],
  };
  const size = 100;
  const NEAR = 45;
  const day = (r: Row | undefined) => Date.parse(`${text(r?.["End Date"]).slice(0, 10)}T00:00:00Z`) / DAY;
  const goal = now / DAY + q.around * 30.44;
  const answer = (rows: Row[], page: number): Ending => ({
    awards: rows.filter((r) => r.generated_internal_id && day(r) >= Math.floor(now / DAY)).map(toAward).sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : b.amount - a.amount)),
    page,
    later: page > 1,
    earlier: rows.length === size && day(rows.at(-1)) > now / DAY,
  });
  if (q.page) return answer(await ask(filters, q.page, size, "End Date"), q.page);

  let page = 1;
  let lo = { at: 0, day: goal + 1_500 };
  let hi: { at: number; day: number } | null = null;
  let best: { rows: Row[]; page: number; off: number } | null = null;
  for (let n = 0; n < 7; n++) {
    const rows = await ask(filters, page, size, "End Date");
    const [first, last] = [day(rows[0]), day(rows.at(-1))];
    const off = !rows.length ? Infinity : first < goal ? goal - first : last > goal ? last - goal : 0;
    if (!best || off < best.off) best = { rows, page, off };
    if (off <= NEAR) break;
    if (last > goal && rows.length === size) lo = { at: page, day: last };
    else if (last > goal) break;
    else hi = { at: page, day: rows.length ? first : goal - 365 };
    if (hi && hi.at - lo.at <= 1) break;
    const between: number | null = hi && lo.at + (hi.at - lo.at) * Math.min(0.85, Math.max(0.15, (lo.day - goal) / Math.max(1, lo.day - hi.day)));
    page = between === null ? Math.min(400, n === 0 ? 8 : lo.at * 3) : Math.min(hi!.at - 1, Math.max(lo.at + 1, Math.round(between)));
  }
  return answer(best!.rows, best!.page);
}

/** Past awards that read like a notice: same agency, ranked by the words they share. Never claims one is the current holder. */
export async function similarAwards(q: { title: string; naics: string; agency: string; office: string; state: string }, now = Date.now()): Promise<Award[]> {
  const [phrases, words] = [keyPhrases(q.title), keyWords(q.title)];
  const industry = /^\d{6}$/.test(q.naics) ? { naics_codes: { require: [q.naics] } } : null;
  const agency = q.agency ? { agencies: [{ type: "awarding", tier: "toptier", name: q.agency }] } : {};
  if (!words.length) throw new UserError("There isn't enough in this notice to look for past awards.");
  // Whole phrases first, in any industry, because offices often change the code between contracts. Then single words within the industry.
  let rows = phrases.length ? await ask({ ...common(6, now), ...agency, keywords: phrases }, 1, 100, "Start Date") : [];
  if (rows.length < 5 && industry) rows = [...rows, ...(await ask({ ...common(6, now), ...agency, ...industry, keywords: words }, 1, 100, "Start Date"))];
  const seen = new Set<string>();
  return rows
    .filter((r) => r.generated_internal_id && !seen.has(r.generated_internal_id) && seen.add(r.generated_internal_id))
    .map(toAward)
    .map((a) => ({ a, like: likeness(q.title, a.about) }))
    .filter((x) => x.like >= 0.25)
    .map(({ a, like }) => ({ a, score: like * 3 + (a.naics === q.naics ? 0.3 : 0) + (q.office && a.office.toLowerCase() === q.office.toLowerCase() ? 0.6 : 0) + (q.state && a.state === q.state ? 0.5 : 0) + (Date.parse(a.end) > now ? 0.3 : 0) + Math.min(0.2, a.amount / 5_000_000) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, 8)
    .map((x) => x.a);
}

export async function awardDetail(id: string): Promise<AwardDetail> {
  if (!/^CONT_AWD_[\w.-]{5,140}$/.test(id)) throw new UserError("That award does not exist.", 404);
  const r = await fetch(`${API}/awards/${encodeURIComponent(id)}/`, { cache: "no-store", signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!r?.ok) throw new UserError(r?.status === 404 ? "USAspending.gov has no page for that award." : "USAspending.gov could not answer right now. Try again in a minute.", r?.status === 404 ? 404 : 502);
  const d = (await r.json()) as { base_and_all_options?: number | null; period_of_performance?: { potential_end_date?: string | null }; latest_transaction_contract_data?: Record<string, string | null> | null };
  const c = d.latest_transaction_contract_data ?? {};
  const offers = Number(c.number_of_offers_received);
  return { lastEnd: d.period_of_performance?.potential_end_date?.slice(0, 10) ?? null, withOptions: d.base_and_all_options ?? null, offers: c.number_of_offers_received && Number.isFinite(offers) ? offers : null, setAside: sentence(c.type_set_aside_description ?? "").replace(/\.$/, ""), competed: sentence(c.extent_competed_description ?? ""), pricing: sentence(c.type_of_contract_pricing_description ?? ""), solicitation: c.solicitation_identifier ?? "" };
}
