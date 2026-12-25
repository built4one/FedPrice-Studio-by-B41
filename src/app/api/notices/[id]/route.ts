import { readNotice } from "@/lib/server/notices";
import { openRoute, shared } from "@/lib/server/open-route";

export const maxDuration = 120;

export const GET = openRoute<{ id: string }>(90, async (request, { id }) => {
  const m = /^(\d{1,12})-(\d{1,7})$/.exec(new URL(request.url).searchParams.get("at") ?? "");
  return Response.json(await readNotice(id, m ? Number(m[1]) : null, m ? Number(m[2]) : null), { headers: shared(1_800) });
});
