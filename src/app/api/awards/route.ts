import { STATE_CODES } from "@/lib/reader/scan";
import { endingSoon, similarAwards } from "@/lib/server/awards";
import { openRoute, shared } from "@/lib/server/open-route";

export const maxDuration = 60;

/** Contract history from USAspending.gov: what is ending soon, or what looks like a notice. */
export const GET = openRoute(12, async (request) => {
  const q = new URL(request.url).searchParams;
  const get = (k: string, max = 200) => (q.get(k) ?? "").trim().slice(0, max);
  const state = STATE_CODES.includes(get("state")) ? get("state") : "";
  const agency = get("agency", 120);
  if (q.has("title")) return Response.json({ awards: await similarAwards({ title: get("title", 300), naics: get("naics", 6), agency, office: get("office", 120), state }) }, { headers: shared(86_400) });
  const money = (k: string) => Math.max(0, Math.min(1e11, Number(get(k)) || 0));
  const naics = get("naics").split(",").filter((c) => /^\d{2,6}$/.test(c)).slice(0, 8);
  return Response.json(await endingSoon({ naics, words: get("q", 80), agency, state, min: money("min"), max: money("max") || null, around: Math.max(0, Math.min(36, Math.round(Number(get("around")) || 0))), page: Math.max(0, Math.min(500, Math.round(Number(get("page")) || 0))) || null }), { headers: shared(43_200) });
});
