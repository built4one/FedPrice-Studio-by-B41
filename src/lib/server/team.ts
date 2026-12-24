import "server-only";
import type { PoolClient } from "pg";
import { query, transaction } from "./db";
import { UserError, type Member } from "./session";

export interface Person {
  id: string;
  name: string;
  email: string;
  role: Member["role"];
}

export const listPeople = (m: Member) => query<Person & Record<string, unknown>>('select u.id, u.name, u.email, m.role from app.member m join app."user" u on u.id = m.user_id where m.workspace_id = $1 order by m.created_at', [m.workspaceId]);

/** Owners change other people, never themselves, so a workspace always keeps an owner. */
async function target(c: PoolClient, m: Member, userId: string): Promise<void> {
  // One change to a workspace's people at a time. Otherwise two owners could demote each other at the same moment.
  await c.query("select 1 from app.workspace where id = $1 for update", [m.workspaceId]);
  const [me, them] = await Promise.all([m.userId, userId].map(async (id) => (await c.query<{ role: string }>("select role from app.member where user_id = $1 and workspace_id = $2", [id, m.workspaceId])).rows[0]));
  if (me?.role !== "owner") throw new UserError("Only a workspace owner can do this.", 403);
  if (userId === m.userId) throw new UserError("You can't change your own access. Ask another owner.");
  if (!them) throw new UserError("That person is not in this workspace.", 404);
}

export async function setRole(m: Member, userId: string, role: Member["role"]): Promise<void> {
  await transaction(async (c) => {
    await target(c, m, userId);
    await c.query("update app.member set role = $3 where user_id = $1 and workspace_id = $2", [userId, m.workspaceId, role]);
  });
}

/** Signs the person out everywhere and closes the account. Their name stays on the history, and their email can be invited again. */
export async function removePerson(m: Member, userId: string): Promise<void> {
  await transaction(async (c) => {
    await target(c, m, userId);
    await c.query('delete from app.session where "userId" = $1', [userId]);
    await c.query('delete from app.account where "userId" = $1', [userId]);
    await c.query("delete from app.link where user_id = $1 or (created_by = $1 and used_at is null)", [userId]);
    await c.query("delete from app.member where user_id = $1 and workspace_id = $2", [userId, m.workspaceId]);
    await c.query('update app."user" set email = $2, "updatedAt" = now() where id = $1', [userId, `${userId}@removed.invalid`]);
  });
}
