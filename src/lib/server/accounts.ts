import "server-only";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { auth } from "./auth";
import { query, transaction } from "./db";
import { HOUR, limit } from "./limit";
import { accountsReady, UserError } from "./session";

export const signUpOpen = () => accountsReady && process.env.SIGN_UP !== "closed";
/** When a code is set, only people who were given it can start a workspace. Invite links don't need it. */
export const signUpCode = () => process.env.SIGN_UP_CODE?.trim() || null;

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

/** Creates a person and their company workspace together. The first person is the owner. */
export async function signUp(input: { name: string; company: string; email: string; password: string; code?: string }, ip: string): Promise<string> {
  if (!signUpOpen()) throw new UserError("New accounts are switched off on this site.", 403);
  const name = checkName(input.name);
  const company = input.company.trim();
  if (!company) throw new UserError("Enter your company's name.");
  const email = checkEmail(input.email);
  checkPassword(input.password);
  await limit(`sign-up:${ip}`, 10, HOUR, "Too many new accounts from this network. Try again in an hour.");
  // Checked after the limit, so the code can't be guessed by trying many.
  const code = signUpCode();
  if (code && input.code?.trim().toLowerCase() !== code.toLowerCase()) throw new UserError("That access code isn't right. Check the one we sent you.", 403);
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
