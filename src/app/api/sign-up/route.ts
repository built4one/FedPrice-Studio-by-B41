import { z } from "zod";
import { signUp } from "@/lib/server/accounts";
import { sameHost } from "@/lib/server/origin";
import { readBody, UserError } from "@/lib/server/session";

const Body = z.object({ name: z.string().max(120), company: z.string().max(160), email: z.string().max(254), password: z.string().max(200), code: z.string().max(100).optional() });

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && !sameHost(origin, request)) throw new UserError("This request came from another site.", 403);
    const ip = (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim().slice(0, 64);
    return Response.json({ email: await signUp(await readBody(request, Body, 5000), ip) });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
    console.error("sign-up failed", e);
    return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500 });
  }
}
