import "server-only";
import { randomBytes } from "node:crypto";
import { query } from "./db";
import { UserError } from "./session";

export const HOUR = 3_600_000;

/** Counts tries for one key and refuses past the limit. The count starts over when the window ends. Uses better-auth's rate limit table. */
export async function limit(key: string, max: number, window: number, message: string): Promise<void> {
  const now = Date.now();
  const [r] = await query<{ count: number }>(
    `insert into app."rateLimit" (id, key, count, "lastRequest") values ($1, $2, 1, $3::bigint)
     on conflict (key) do update set count = case when app."rateLimit"."lastRequest" < $4::bigint then 1 else app."rateLimit".count + 1 end,
       "lastRequest" = case when app."rateLimit"."lastRequest" < $4::bigint then $3::bigint else app."rateLimit"."lastRequest" end
     returning count`,
    [randomBytes(12).toString("hex"), key, now, now - window],
  );
  if (r.count > max) throw new UserError(message, 429);
}

/** AI reads and add-on questions cost the site's owner money, so each company gets a set number a day. */
export async function paidCall(kind: "ai" | "ptw", workspaceId: string): Promise<void> {
  const max = Math.max(1, Math.floor(Number(process.env.PAID_CALLS_PER_DAY)) || 40);
  await limit(`${kind}:${workspaceId}`, max, 24 * HOUR, `Your company has used its ${max} ${kind === "ai" ? "AI reads" : "Price to Win questions"} for today. Everything else still works.`);
}
