import { z } from "zod";
import { memberRoute, readBody } from "@/lib/server/session";
import { removePerson, setRole } from "@/lib/server/team";

type Params = { id: string };

export const PUT = memberRoute<Params>(async (request, member, { id }) => {
  const { role } = await readBody(request, z.object({ role: z.enum(["owner", "member"]) }));
  await setRole(member, id, role);
  return Response.json({ ok: true });
});
export const DELETE = memberRoute<Params>(async (_request, member, { id }) => {
  await removePerson(member, id);
  return Response.json({ ok: true });
});
