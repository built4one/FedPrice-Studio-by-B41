import escalation from "@/data/escalation.json";
import wages from "@/data/wages.json";
import type { LaborLine } from "../engine/types";

type Wage = { title: string; p25: number; p50: number; p75: number };
export const OCCUPATIONS = wages.occupations as Record<string, Wage>;
const STATE_FACTOR = wages.states as Record<string, number>;
export const WAGE_YEAR = wages.year;
export const WAGE_SOURCE = `BLS Occupational Employment and Wage Statistics, May ${wages.year}`;

/** Federal job titles rarely match BLS names, so common ones are mapped here. First match wins. */
const TITLES: Array<[RegExp, string]> = [
  [/program manager|program director|portfolio manager/, "11-3021"],
  [/project manager|project lead|task (order )?(manager|lead)|scrum|agile coach|delivery manager|project coordinator|project control|scheduler/, "13-1082"],
  [/(enterprise|solutions?|cloud|network|infrastructure|security) architect/, "15-1241"],
  [/database architect|data architect/, "15-1243"],
  [/data (scientist|engineer)|machine learning|artificial intelligence|\bai\b|\bml\b/, "15-2051"],
  [/data analyst|statistic/, "15-2041"],
  [/data entry/, "43-9021"],
  [/cyber|information (system )?security|infosec|\bisso\b|\bissm\b|\bsoc analyst|penetration|incident response|\brmf\b|security (engineer|analyst|control)/, "15-1212"],
  [/devops|devsecops|site reliability|cloud engineer|software|full[- ]?stack|back[- ]?end|front[- ]?end developer|application developer|mobile developer|developer/, "15-1252"],
  [/web (developer|administrator)|webmaster/, "15-1254"],
  [/\bux\b|\bui\b|user experience|interface design/, "15-1255"],
  [/quality assurance (tester|engineer|analyst)|\bqa\b|software test|test (engineer|analyst|lead)|tester/, "15-1253"],
  [/database admin|\bdba\b/, "15-1242"],
  [/system(s)? admin|sys ?admin|network admin|server admin|windows admin|linux admin|virtualization/, "15-1244"],
  [/network (engineer|technician|support)|noc\b/, "15-1231"],
  [/help ?desk|service desk|desktop|deskside|tier (1|2|i|ii)\b|user support|it support|field (service )?technician/, "15-1232"],
  [/business analyst|requirements analyst|functional analyst|system(s)? analyst|erp/, "15-1211"],
  [/system(s)? engineer|integration engineer/, "15-1299"],
  [/operations research|modeling and simulation/, "15-2031"],
  [/management analyst|consultant|program analyst|policy analyst|strategy|change management|process improvement|acquisition (analyst|specialist|support)|subject matter expert|\bsme\b|\bseta\b/, "13-1111"],
  [/contract (specialist|administrator|analyst)|procurement|purchas|buyer/, "13-1020"],
  [/cost (estimat|analyst)|pricing/, "13-1051"],
  [/budget|financial analyst|finance/, "13-2051"],
  [/account|audit/, "13-2011"],
  [/bookkeep|payroll clerk/, "43-3031"],
  [/logistic|supply (chain|specialist)|property (book|manager)|asset manage/, "13-1081"],
  [/warehouse|inventory|stock/, "53-7065"],
  [/human resource|\bhr\b|recruit|staffing/, "13-1071"],
  [/instructional design|curriculum/, "25-9031"],
  [/train(er|ing)|instructor/, "13-1151"],
  [/technical writer|documentation|technical editor/, "27-3042"],
  [/editor/, "27-3041"],
  [/graphic|visual (designer|information)|multimedia/, "27-1024"],
  [/communications|public affairs|outreach|social media/, "27-3031"],
  [/translator|interpreter|linguist/, "27-3091"],
  [/event|conference planner|meeting planner/, "13-1121"],
  [/executive assistant/, "43-6011"],
  [/administrative|secretary|office (assistant|admin)/, "43-6014"],
  [/receptionist/, "43-4171"],
  [/customer service|call center|contact center/, "43-4051"],
  [/dispatcher/, "43-5031"],
  [/clerk|records/, "43-9061"],
  [/aerospace|avionics engineer/, "17-2011"],
  [/civil engineer|structural engineer/, "17-2051"],
  [/electrical engineer/, "17-2071"],
  [/electronics engineer/, "17-2072"],
  [/mechanical engineer/, "17-2141"],
  [/environmental engineer/, "17-2081"],
  [/industrial engineer/, "17-2112"],
  [/safety (engineer)/, "17-2111"],
  [/safety|\bssho\b/, "19-5011"],
  [/engineer/, "17-2199"],
  [/environmental (scientist|specialist)/, "19-2041"],
  [/architect\b/, "17-1011"],
  [/cad|draft/, "17-3011"],
  [/attorney|counsel|lawyer/, "23-1011"],
  [/paralegal/, "23-2011"],
  [/nurse practitioner/, "29-1171"],
  [/licensed (practical|vocational)|\blpn\b|\blvn\b/, "29-2061"],
  [/registered nurse|\brn\b|nurse/, "29-1141"],
  [/medical assistant/, "31-9092"],
  [/nursing assistant|\bcna\b/, "31-1131"],
  [/physician assistant/, "29-1071"],
  [/physician|doctor/, "29-1229"],
  [/medical (record|cod)/, "29-2072"],
  [/psycholog/, "19-3033"],
  [/social worker/, "21-1022"],
  [/guard|protective|security officer|screener/, "33-9032"],
  [/(custodial|janitorial|housekeeping).*(supervisor|lead|manager)|(supervisor|lead).*(custodial|janitorial|housekeeping)/, "37-1011"],
  [/janitor|custod|cleaner/, "37-2011"],
  [/housekeep/, "37-2012"],
  [/landscap.*(supervisor|lead|foreman)/, "37-1012"],
  [/landscap|grounds|lawn|mow/, "37-3011"],
  [/pest/, "37-2021"],
  [/cook|chef/, "35-2012"],
  [/food service|mess attendant/, "35-2021"],
  [/hvac|heating|refrigeration/, "49-9021"],
  [/electrician/, "47-2111"],
  [/plumb|pipefit/, "47-2152"],
  [/carpent/, "47-2031"],
  [/paint/, "47-2141"],
  [/weld/, "51-4121"],
  [/machinist/, "51-4041"],
  [/superintendent|construction (supervisor|foreman)|foreman/, "47-1011"],
  [/construction manager/, "11-9021"],
  [/inspector|quality control/, "47-4011"],
  [/laborer/, "47-2061"],
  [/facilit(y|ies) manager/, "11-9141"],
  [/maintenance|building engineer|handyman/, "49-9071"],
  [/aircraft/, "49-3011"],
  [/mechanic/, "49-3023"],
  [/shuttle|bus driver/, "53-3053"],
  [/truck driver/, "53-3032"],
  [/driver|courier/, "53-3033"],
  [/research(er| scientist| associate)/, "19-1042"],
  [/analyst/, "13-1111"],
  [/supervisor|site lead|team lead/, "43-1011"],
  [/manager/, "11-1021"],
];

const stem = (w: string) => w.replace(/(ers|er|ors|or|ing|ians|ian|ists|ist|s)$/, "");
const words = (s: string) => new Set((s.toLowerCase().match(/[a-z]{4,}/g) ?? []).map(stem));

export function matchOccupation(title: string): string | null {
  const t = title.toLowerCase().replace(/[^a-z0-9& ]+/g, " ");
  const known = TITLES.find(([re]) => re.test(t));
  if (known) return known[1];
  const w = words(title);
  let best: { soc: string; score: number } | null = null;
  for (const [soc, o] of Object.entries(OCCUPATIONS)) {
    const ow = words(o.title);
    const shared = [...ow].filter((x) => w.has(x)).length;
    const score = shared / Math.max(1, ow.size);
    if (score >= 0.5 && (!best || score > best.score)) best = { soc, score };
  }
  return best?.soc ?? null;
}

export function guessLevel(title: string): LaborLine["level"] {
  if (/\b(senior|sr|lead|principal|chief|expert|sme|director|iii|iv|v|level (3|4|5)|3|4)\b/i.test(title)) return "senior";
  // A manager of technicians is paid from the top of the technician range. Project and program managers have their own job data.
  if (/\b(manager|supervisor|foreman|team leader)\b/i.test(title) && !/^11-|^13-1082/.test(matchOccupation(title) ?? "11-")) return "senior";
  if (/\b(junior|jr|entry|associate|assistant|trainee|apprentice|i|level 1|tier 1|1)\b/i.test(title)) return "entry";
  return "typical";
}

const YEAR_MS = 365.25 * 86_400_000;
const RATES = escalation.annualPercent as Record<string, number>;
/** Pay level relative to the start of 2015, from the BLS Employment Cost Index. */
function payLevel(at: number): number {
  const year = new Date(at).getUTCFullYear();
  const rate = (y: number) => 1 + (RATES[y] ?? escalation.futurePercent) / 100;
  let level = 1;
  for (let y = 2015; y < year; y++) level *= rate(y);
  return level * rate(year) ** ((at - Date.UTC(year, 0, 1)) / YEAR_MS);
}
/** Yearly pay growth in the latest BLS index, offered as the default for option years. */
export const RECENT_PAY_GROWTH = escalation.futurePercent / 100;
export const PAY_GROWTH_SOURCE = "BLS Employment Cost Index, private industry wages and salaries";

export interface PayRange {
  occupation: string;
  low: number;
  middle: number;
  high: number;
  /** State the range is adjusted to, or null for the national range. */
  state: string | null;
}

/** What people in this job earn: the middle half of the market, brought forward from the survey date. */
export function payRange(soc: string | null, state: string | null, today: number = Date.now()): PayRange | null {
  const o = soc ? OCCUPATIONS[soc] : undefined;
  if (!o) return null;
  const local = state ? STATE_FACTOR[state.toUpperCase()] : undefined;
  const k = (local ?? 1) * Math.max(1, payLevel(today) / payLevel(Date.parse(`${WAGE_YEAR}-05-01`)));
  const to = (n: number) => Math.round(n * k * 100) / 100;
  return { occupation: o.title, low: to(o.p25), middle: to(o.p50), high: to(o.p75), state: local ? state!.toUpperCase() : null };
}

/** Work at a Government site is priced at local wages. Work from your own offices can be staffed anywhere. */
export const rangeFor = (line: Pick<LaborLine, "soc" | "site">, state: string | null, today?: number) => payRange(line.soc, line.site === "government" ? state : null, today);
export const suggestedPay = (r: PayRange, level: LaborLine["level"]) => (level === "entry" ? r.low : level === "senior" ? r.high : r.middle);
