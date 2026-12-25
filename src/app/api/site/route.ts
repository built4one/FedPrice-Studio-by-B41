import { openRoute } from "@/lib/server/open-route";
import { UserError } from "@/lib/server/session";
import { readCompanySite } from "@/lib/server/site";

export const maxDuration = 30;

/** Reads a company's public website and answers with what it says about itself. Nothing is kept here. */
export const POST = openRoute(6, async (request) => {
  const body = (await request.json().catch(() => null)) as { site?: unknown } | null;
  if (typeof body?.site !== "string") throw new UserError("Enter a website address, such as example.com.");
  return Response.json(await readCompanySite(body.site), { headers: { "Cache-Control": "no-store" } });
});
