import { z } from "zod";
import { createLink } from "@/lib/server/links";
import { memberRoute, readBody } from "@/lib/server/session";

const Body = z.discriminatedUnion("kind", [z.object({ kind: z.literal("join") }), z.object({ kind: z.literal("reset"), userId: z.string().max(100) })]);

export const POST = memberRoute(async (request, member) => {
  const body = await readBody(request, Body);
  const path = await createLink(member, body.kind, body.kind === "reset" ? body.userId : undefined);
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return Response.json({ url: `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https"}://${host}${path}` });
});
