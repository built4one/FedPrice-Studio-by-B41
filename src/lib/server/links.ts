import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { auth } from "./auth";
import { checkEmail, checkName, checkPassword, insertUser } from "./accounts";
import { query, transaction } from "./db";
import { UserError, type Member } from "./session";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export interface LinkInfo {
  kind: "join" | "reset";
  workspace: string;
  role: "owner" | "member";
  email: string | null;
}

export async function createLink(member: Member, kind: "join" | "reset", userId?: string): Promise<string> {
  if (member.role !== "owner") throw new UserError("Only a workspace owner can do this.", 403);
  if (kind === "reset") {
    const [target] = await query("select 1 from app.member where user_id = $1 and workspace_id = $2", [userId ?? "", member.workspaceId]);
    if (!target) throw new UserError("That person is not in this workspace.", 404);
  }
  const token = randomBytes(24).toString("base64url");
  await query("insert into app.link (token_hash, kind, workspace_id, user_id, created_by, expires_at) values ($1, $2, $3, $4, $5, now() + $6::interval)", [hash(token), kind, member.workspaceId, kind === "reset" ? userId : null, member.userId, kind === "reset" ? "1 day" : "7 days"]);
  return `/welcome/${token}`;
}

export async function readLink(token: string): Promise<LinkInfo | null> {
  const [l] = await query<LinkInfo>(
    `select l.kind, w.name as workspace, l.role, u.email from app.link l join app.workspace w on w.id = l.workspace_id left join app."user" u on u.id = l.user_id
     where l.token_hash = $1 and l.used_at is null and l.expires_at > now()`,
    [hash(token)],
  );
  return l ?? null;
}

/** Uses up a one-time link: creates the account, or sets the new password. Returns the email to sign in with. */
export async function acceptLink(token: string, input: { name: string; email: string; password: string }): Promise<string> {
  checkPassword(input.password);
  const ctx = await auth.$context;
  const password = await ctx.password.hash(input.password);
  const claim = async () => {
    const [l] = await query<{ kind: "join" | "reset"; workspace_id: string; role: string; user_id: string | null }>("update app.link set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning kind, workspace_id, role, user_id", [hash(token)]);
    if (!l) throw new UserError("This link has expired or was already used. Ask your workspace owner for a new one.", 410);
    return l;
  };
  const release = () => query("update app.link set used_at = null where token_hash = $1", [hash(token)]);

  const [info] = await query<{ kind: string }>("select kind from app.link where token_hash = $1", [hash(token)]);
  if (info?.kind === "reset") {
    const l = await claim();
    await ctx.internalAdapter.updatePassword(l.user_id!, password);
    await ctx.internalAdapter.deleteUserSessions(l.user_id!);
    const [u] = await query<{ email: string }>('select email from app."user" where id = $1', [l.user_id]);
    return u.email;
  }

  const email = checkEmail(input.email);
  const name = checkName(input.name);
  const [taken] = await query('select 1 from app."user" where email = $1', [email]);
  if (taken) throw new UserError("That email already has an account. Sign in instead.", 409);
  const l = await claim();
  try {
    await transaction(async (c) => {
      const id = await insertUser(c, { name, email, password });
      await c.query("insert into app.member (user_id, workspace_id, role) values ($1, $2, $3)", [id, l.workspace_id, l.role]);
    });
  } catch (e) {
    await release();
    throw e;
  }
  return email;
}
