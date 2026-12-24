import { aiReady } from "@/lib/ai/ask";
import { ptwReady } from "@/lib/addons/ptw/connection";
import { databaseMode, query } from "@/lib/server/db";
import { accountsReady } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Says what is switched on, so a new deployment can be checked in one look. */
export async function GET() {
  let database = databaseMode !== "off";
  try {
    if (database) await query("select 1 from app.bid limit 1");
  } catch (e) {
    console.error("health check failed", e);
    database = false;
  }
  return Response.json({ ok: databaseMode === "off" || database, accounts: accountsReady && database, ai: aiReady(), priceToWin: ptwReady() }, { status: databaseMode === "off" || database ? 200 : 503 });
}
