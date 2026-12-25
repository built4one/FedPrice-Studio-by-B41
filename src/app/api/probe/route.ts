import { Client } from "pg";

export const dynamic = "force-dynamic";

/** Temporary: finds which pooler address serves a Supabase project. Never sends a real password. Removed once known. */
export async function GET(request: Request) {
  const ref = new URL(request.url).searchParams.get("ref") ?? "";
  if (process.env.VERCEL_ENV === "production" || !/^[a-z]{20}$/.test(ref)) return new Response(null, { status: 404 });
  const out: Record<string, string> = {};
  await Promise.all([0, 1, 2, 3, 4, 5].map(async (n) => {
    const c = new Client({ host: `aws-${n}-us-east-1.pooler.supabase.com`, port: 5432, database: "postgres", user: `postgres.${ref}`, password: "not-the-password", ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 8000 });
    c.on("error", () => undefined);
    try { await c.connect(); await c.end(); out[n] = "connected"; } catch (e) { out[n] = String((e as Error).message).replaceAll(ref, "<ref>").slice(0, 90); }
  }));
  return Response.json(out);
}
