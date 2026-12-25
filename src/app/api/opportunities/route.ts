import { z } from "zod";
import { Opportunity } from "@/lib/capture/types";
import { Bid } from "@/lib/engine/types";
import { addOpportunity, listOpportunities } from "@/lib/server/capture";
import { memberRoute, readBody } from "@/lib/server/session";

const Body = z.object({ doc: Opportunity, bid: Bid.optional() });

export const GET = memberRoute(async (_request, member) => Response.json({ opportunities: await listOpportunities(member) }));
export const POST = memberRoute(async (request, member) => {
  const { doc, bid } = await readBody(request, Body);
  return Response.json(await addOpportunity(member, doc, bid), { status: 201 });
});
