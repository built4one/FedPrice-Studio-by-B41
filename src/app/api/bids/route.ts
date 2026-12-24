import { z } from "zod";
import { emptyBid } from "@/lib/engine/new-bid";
import { Bid } from "@/lib/engine/types";
import { sampleBid } from "@/lib/sample";
import { createBid, listBids, readBid } from "@/lib/server/bids";
import { listRates } from "@/lib/server/rates";
import { memberRoute, readBody } from "@/lib/server/session";

/** Start blank, from the sample, from another bid, or from a bid built in the demo. */
const Body = z.object({ title: z.string().max(300).optional(), kind: z.enum(["firm", "rough"]).optional(), sample: z.boolean().optional(), copy: z.string().max(40).optional(), doc: Bid.optional() });

export const GET = memberRoute(async (_request, member) => Response.json({ bids: await listBids(member) }));

export const POST = memberRoute(async (request, member) => {
  const body = await readBody(request, Body);
  let doc: Bid;
  if (body.doc) doc = body.doc;
  else if (body.copy) {
    const from = (await readBid(member, body.copy)).doc;
    doc = { ...from, basics: { ...from.basics, title: `${from.basics.title} (copy)` }, target: null };
  } else if (body.sample) doc = sampleBid();
  else {
    const [rates] = await listRates(member);
    doc = emptyBid(body.title?.trim() || "New bid", rates?.data.rates);
    doc.basics.kind = body.kind ?? "firm";
  }
  return Response.json({ id: await createBid(member, doc) }, { status: 201 });
});
