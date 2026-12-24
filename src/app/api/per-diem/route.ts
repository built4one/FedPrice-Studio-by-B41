import { perDiem } from "@/lib/server/per-diem";
import { UserError } from "@/lib/server/session";

/** Public GSA rates, so this also works in the demo. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  try {
    return Response.json(await perDiem(q.get("city") ?? "", q.get("state") ?? "", q.get("date")), { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
    console.error("per diem lookup failed", e);
    return Response.json({ error: "GSA did not answer. Type the rates in from gsa.gov/perdiem." }, { status: 502 });
  }
}
