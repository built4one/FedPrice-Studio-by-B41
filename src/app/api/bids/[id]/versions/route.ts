import { z } from "zod";
import { readHistory, saveVersion } from "@/lib/server/bids";
import { memberRoute, readBody } from "@/lib/server/session";

export const POST = memberRoute<{ id: string }>(async (request, member, { id }) => {
  const { label } = await readBody(request, z.object({ label: z.string().trim().min(1).max(160) }));
  await saveVersion(member, id, label);
  return Response.json(await readHistory(member, id), { status: 201 });
});
