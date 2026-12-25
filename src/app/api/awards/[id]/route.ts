import { awardDetail } from "@/lib/server/awards";
import { openRoute, shared } from "@/lib/server/open-route";

export const GET = openRoute<{ id: string }>(60, async (_request, { id }) => Response.json(await awardDetail(id), { headers: shared(86_400) }));
