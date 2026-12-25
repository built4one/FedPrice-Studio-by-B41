import { z } from "zod";
import { Partner } from "@/lib/capture/types";
import { addPartner, listPartners } from "@/lib/server/capture";
import { memberRoute, readBody } from "@/lib/server/session";

const Body = z.object({ doc: Partner });

export const GET = memberRoute(async (_request, member) => Response.json({ partners: await listPartners(member) }));
export const POST = memberRoute(async (request, member) => Response.json({ id: await addPartner(member, (await readBody(request, Body, 40_000)).doc) }, { status: 201 }));
