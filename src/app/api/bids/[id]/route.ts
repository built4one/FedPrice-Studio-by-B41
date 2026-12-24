import { z } from "zod";
import { Bid } from "@/lib/engine/types";
import { deleteBid, readBid, readHistory, saveBid } from "@/lib/server/bids";
import { memberRoute, readBody } from "@/lib/server/session";

type Params = { id: string };

export const GET = memberRoute<Params>(async (_request, member, { id }) => Response.json({ ...(await readBid(member, id)), ...(await readHistory(member, id)) }));
export const PUT = memberRoute<Params>(async (request, member, { id }) => {
  const { rev, doc } = await readBody(request, z.object({ rev: z.number().int(), doc: Bid }));
  return Response.json({ rev: await saveBid(member, id, rev, doc) });
});
export const DELETE = memberRoute<Params>(async (_request, member, { id }) => {
  await deleteBid(member, id);
  return Response.json({ ok: true });
});
