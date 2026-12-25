import { z } from "zod";
import { Partner } from "@/lib/capture/types";
import { removePartner, savePartner } from "@/lib/server/capture";
import { memberRoute, readBody } from "@/lib/server/session";

const Body = z.object({ rev: z.number().int(), doc: Partner });

export const PUT = memberRoute<{ id: string }>(async (request, member, { id }) => {
  const { rev, doc } = await readBody(request, Body, 40_000);
  return Response.json({ rev: await savePartner(member, id, rev, doc) });
});
export const DELETE = memberRoute<{ id: string }>(async (_request, member, { id }) => {
  await removePartner(member, id);
  return Response.json({ ok: true });
});
