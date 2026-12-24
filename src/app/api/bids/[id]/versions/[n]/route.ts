import { readVersion } from "@/lib/server/bids";
import { memberRoute, UserError } from "@/lib/server/session";

export const GET = memberRoute<{ id: string; n: string }>(async (_request, member, { id, n }) => {
  if (!/^\d{1,6}$/.test(n)) throw new UserError("That version does not exist.", 404);
  return Response.json({ doc: await readVersion(member, id, Number(n)) });
});
