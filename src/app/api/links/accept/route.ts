import { z } from "zod";
import { acceptLink } from "@/lib/server/links";
import { UserError } from "@/lib/server/session";

const Body = z.object({ token: z.string().max(100), name: z.string().max(120).default(""), email: z.string().max(254).default(""), password: z.string().max(200) });

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Fill in every field." }, { status: 400 });
  try {
    return Response.json({ email: await acceptLink(body.data.token, body.data) });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
    console.error("link accept failed", e);
    return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500 });
  }
}
