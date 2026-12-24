import { z } from "zod";
import { readHistory, setStatus } from "@/lib/server/bids";
import { memberRoute, readBody } from "@/lib/server/session";
import { STATUSES } from "@/lib/status";

export const POST = memberRoute<{ id: string }>(async (request, member, { id }) => {
  const { to, rev } = await readBody(request, z.object({ to: z.enum(STATUSES), rev: z.number().int() }));
  const next = await setStatus(member, id, to, rev);
  return Response.json({ ...next, ...(await readHistory(member, id)) });
});
