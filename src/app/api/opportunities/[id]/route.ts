import { z } from "zod";
import { Opportunity } from "@/lib/capture/types";
import { readOpportunity, removeOpportunity, saveOpportunity } from "@/lib/server/capture";
import { memberRoute, readBody } from "@/lib/server/session";

const Body = z.object({ rev: z.number().int(), doc: Opportunity });

export const GET = memberRoute<{ id: string }>(async (_request, member, { id }) => Response.json(await readOpportunity(member, id)));
export const PUT = memberRoute<{ id: string }>(async (request, member, { id }) => {
  const { rev, doc } = await readBody(request, Body, 600_000);
  return Response.json(await saveOpportunity(member, id, rev, doc));
});
export const DELETE = memberRoute<{ id: string }>(async (_request, member, { id }) => {
  await removeOpportunity(member, id);
  return Response.json({ ok: true });
});
