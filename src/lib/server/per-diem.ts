import "server-only";
import { UserError } from "./session";

export interface PerDiem {
  city: string;
  state: string;
  /** The highest monthly lodging rate of the year, so an estimate made now is not short later. */
  lodging: number;
  meals: number;
  fiscalYear: number;
  /** True when the city has no rate of its own and the national standard rate applies. */
  standard: boolean;
}

interface Reply {
  rates?: Array<{ rate?: Array<{ city?: string; county?: string; meals?: number; standardRate?: string | boolean; months?: { month?: Array<{ value?: number }> } }> }>;
}

const fiscalYear = (d: Date) => d.getUTCFullYear() + (d.getUTCMonth() >= 9 ? 1 : 0);

export async function perDiem(city: string, state: string, date: string | null): Promise<PerDiem> {
  const name = city.trim().replace(/\s+/g, " ");
  const st = state.trim().toUpperCase();
  if (!/^[\p{L} .'’/-]{2,60}$/u.test(name) || !/^[A-Z]{2}$/.test(st)) throw new UserError("Enter a city and a two-letter state.");
  const now = fiscalYear(new Date());
  const asked = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? fiscalYear(new Date(`${date}T00:00:00Z`)) : now;
  // GSA publishes one year ahead at most.
  for (const year of [...new Set([Math.min(asked, now + 1), now])]) {
    const key = process.env.GSA_API_KEY ?? "DEMO_KEY";
    // GSA matches on names without punctuation.
    const path = encodeURIComponent(name.replace(/[.'’]/g, "").replace(/[-/]/g, " "));
    const r = await fetch(`https://api.gsa.gov/travel/perdiem/v2/rates/city/${path}/state/${st}/year/${year}`, { headers: { "x-api-key": key }, next: { revalidate: 86_400 }, signal: AbortSignal.timeout(10_000) });
    if (r.status === 429) throw new UserError("The GSA lookup is at its hourly limit. Type the rates in from gsa.gov/perdiem, or try again later.", 429);
    if (!r.ok) throw new Error(`GSA answered ${r.status}`);
    const all = ((await r.json()) as Reply).rates?.[0]?.rate ?? [];
    if (!all.length) continue;
    const isStandard = (x: (typeof all)[number]) => x.standardRate === true || x.standardRate === "true" || /standard/i.test(x.city ?? "");
    const hit = all.find((x) => !isStandard(x) && (x.city ?? "").toLowerCase().includes(name.toLowerCase())) ?? all.find((x) => !isStandard(x)) ?? all[0];
    const lodging = Math.max(0, ...(hit.months?.month ?? []).map((m) => m.value ?? 0));
    if (lodging > 0 && hit.meals) return { city: hit.city ?? name, state: st, lodging, meals: hit.meals, fiscalYear: year, standard: isStandard(hit) };
  }
  throw new UserError("GSA has no rate for that place. Check the spelling, or type the rates in.", 404);
}
