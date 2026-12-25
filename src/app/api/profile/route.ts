import { z } from "zod";
import { Profile } from "@/lib/capture/types";
import { readProfile, saveProfile } from "@/lib/server/capture";
import { memberRoute, readBody } from "@/lib/server/session";

const Body = z.object({ rev: z.number().int(), doc: Profile });

export const GET = memberRoute(async (_request, member) => Response.json(await readProfile(member)));
export const PUT = memberRoute(async (request, member) => {
  const { rev, doc } = await readBody(request, Body, 60_000);
  return Response.json({ rev: await saveProfile(member, rev, doc) });
});
