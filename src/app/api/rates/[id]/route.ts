import { z } from "zod";
import { RateSet } from "@/lib/rates/types";
import { deleteRates, saveRates } from "@/lib/server/rates";
import { memberRoute, readBody } from "@/lib/server/session";

type Params = { id: string };

export const PUT = memberRoute<Params>(async (request, member, { id }) => {
  const { name, rev, data } = await readBody(request, z.object({ name: z.string().trim().min(1).max(160), rev: z.number().int(), data: RateSet }));
  return Response.json({ rev: await saveRates(member, id, rev, name, data) });
});
export const DELETE = memberRoute<Params>(async (_request, member, { id }) => {
  await deleteRates(member, id);
  return Response.json({ ok: true });
});
