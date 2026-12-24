import "server-only";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { auth } from "./auth";
import { query, transaction } from "./db";
import { accountsReady, UserError } from "./session";

export const signUpOpen = () => accountsReady && process.env.SIGN_UP !== "closed";

export function checkPassword(p: string): void {
  if (p.length < 10) throw new UserError("Use at least 10 characters for the password.");
  if (p.length > 128) throw new UserError("Use at most 128 characters for the password.");
}
export function checkEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError("Enter a valid email address.");
  return email;
}
export function checkName(raw: string): string {
  const name = raw.trim();
  if (!name) throw new UserError("Enter your name.");
  return name;
}

export async function insertUser(c: PoolClient, u: { name: string; email: string; password: string }): Promise<string> {
  const id = randomBytes(16).toString("hex");
  await c.query('insert into app."user" (id, name, email, "emailVerified") values ($1, $2, $3, false)', [id, u.name, u.email]);
  await c.query('insert into app.account (id, "accountId", "providerId", "userId", password) values ($1, $2, \'credential\', $2, $3)', [randomBytes(16).toString("hex"), id, u.password]);
  return id;
}

/** Counts tries from one address in the last hour, in the table better-auth uses for its own limits. */
async function limit(key: string, max: number): Promise<void> {
  const [r] = await query<{ count: number }>(
    `insert into app."rateLimit" (id, key, count, "lastRequest") values ($1, $2, 1, $3)
     on conflict (key) do update set count = case when app."rateLimit"."lastRequest" < $3 - 3600000 then 1 else app."rateLimit".count + 1 end,
       "lastRequest" = case when app."rateLimit"."lastRequest" < $3 - 3600000 then $3 else app."rateLimit"."lastRequest" end
     returning count`,
    [randomBytes(12).toString("hex"), key, Date.now()],
  );
  if (r.count > max) throw new UserError("Too many new accounts from this network. Try again in an hour.", 429);
}

/** Creates a person and their company workspace together. The first person is the owner. */
export async function signUp(input: { name: string; company: string; email: string; password: string }, ip: string): Promise<string> {
  if (!signUpOpen()) throw new UserError("New accounts are switched off on this site.", 403);
  const name = checkName(input.name);
  const company = input.company.trim();
  if (!company) throw new UserError("Enter your company's name.");
  const email = checkEmail(input.email);
  checkPassword(input.password);
  await limit(`sign-up:${ip}`, 10);
  const [taken] = await query('select 1 from app."user" where email = $1', [email]);
  if (taken) throw new UserError("That email already has an account. Sign in instead.", 409);
  const password = await (await auth.$context).password.hash(input.password);
  await transaction(async (c) => {
    const id = await insertUser(c, { name, email, password });
    const w = await c.query<{ id: string }>("insert into app.workspace (name) values ($1) returning id", [company]);
    await c.query("insert into app.member (user_id, workspace_id, role) values ($1, $2, 'owner')", [id, w.rows[0].id]);
  });
  return email;
}
