import { z } from "zod";
import { RateSet } from "@/lib/rates/types";
import { createRates } from "@/lib/server/rates";
import { memberRoute, readBody } from "@/lib/server/session";

export const POST = memberRoute(async (request, member) => {
  const { name, data } = await readBody(request, z.object({ name: z.string().trim().min(1).max(160), data: RateSet }));
  return Response.json({ id: await createRates(member, name, data) }, { status: 201 });
});
