import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import type { z } from "zod";
import { databaseMode, query } from "./db";
import { auth, secretReady } from "./auth";
import { sameHost } from "./origin";

export interface Member {
  userId: string;
  name: string;
  email: string;
  workspaceId: string;
  workspace: string;
  role: "owner" | "member";
}

/** False when the app is hosted without a database or a session secret. The demo and the tools still work. */
export const accountsReady = databaseMode !== "off" && secretReady;

/** The signed-in person and their workspace, or null. Every data query is limited to this workspace. */
export async function currentMember(): Promise<Member | null> {
  // Asked for first, so a page built before the database was set up isn't frozen as "nobody is signed in".
  const sent = await headers();
  // Visitors have no session to look up, so the public pages keep working when the database doesn't.
  if (!accountsReady || !getSessionCookie(sent)) return null;
  const session = await auth.api.getSession({ headers: sent });
  if (!session) return null;
  const [m] = await query<{ workspace_id: string; name: string; role: Member["role"] }>("select m.workspace_id, w.name, m.role from app.member m join app.workspace w on w.id = m.workspace_id where m.user_id = $1", [session.user.id]);
  return m ? { userId: session.user.id, name: session.user.name, email: session.user.email, workspaceId: m.workspace_id, workspace: m.name, role: m.role } : null;
}

export async function requireMember(): Promise<Member> {
  const m = await currentMember();
  if (!m) redirect("/sign-in");
  return m;
}

type Handler<P> = (request: Request, member: Member, params: P) => Promise<Response>;

/** Wraps an API route: signed-in members only, same-origin writes only, plain error messages. */
export function memberRoute<P = Record<string, never>>(handler: Handler<P>) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    if (request.method !== "GET") {
      const origin = request.headers.get("origin");
      if (origin && !sameHost(origin, request)) return Response.json({ error: "This request came from another site." }, { status: 403 });
    }
    const member = await currentMember();
    if (!member) return Response.json({ error: "Sign in to continue." }, { status: 401 });
    try {
      return await handler(request, member, await context.params);
    } catch (e) {
      if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
      console.error("request failed", new URL(request.url).pathname, e);
      return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500 });
    }
  };
}

/** Reads a JSON body against a schema and says in words what is wrong with it. */
export async function readBody<T extends z.ZodType>(request: Request, schema: T, limit = 3_000_000): Promise<z.infer<T>> {
  const text = await request.text();
  if (text.length > limit) throw new UserError("That is too much data for one request.", 413);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new UserError("That request is not valid.");
  }
  const r = schema.safeParse(json);
  if (!r.success) throw new UserError(`Some values are not valid: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join(" ") || "request"} (${i.message.toLowerCase()})`).join("; ")}.`);
  return r.data;
}

/** An error whose message is safe and useful to show. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
