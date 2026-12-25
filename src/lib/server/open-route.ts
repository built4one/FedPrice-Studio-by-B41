import "server-only";
import { UserError } from "./session";

const recent = new Map<string, { n: number; until: number }>();

/** A public lookup anyone can use without an account. Keeps one visitor from sending a flood of questions through this server. */
export function openRoute<P = Record<string, never>>(perMinute: number, handler: (request: Request, params: P) => Promise<Response>) {
  return async (request: Request, context: { params: Promise<P> }): Promise<Response> => {
    const now = Date.now();
    const who = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (recent.size > 5_000) for (const [k, v] of recent) if (v.until < now) recent.delete(k);
    const key = `${perMinute}:${who}`;
    const r = recent.get(key);
    if (!r || r.until < now) recent.set(key, { n: 1, until: now + 60_000 });
    else if (++r.n > perMinute) return Response.json({ error: "That is a lot of lookups at once. Wait a minute and try again." }, { status: 429 });
    try {
      return await handler(request, await context.params);
    } catch (e) {
      if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
      console.error("lookup failed", new URL(request.url).pathname, e);
      return Response.json({ error: "The Government's site did not answer. Try again in a minute." }, { status: 502 });
    }
  };
}

/** Public data that is the same for everyone, so the hosting network can keep a copy. */
export const shared = (seconds: number, browser = Math.min(seconds, 900)) => ({ "Cache-Control": `public, max-age=${browser}, s-maxage=${seconds}, stale-while-revalidate=86400` });

/** Sends bytes that are already compressed as a gzip file, for the page to unpack. A Content-Encoding header would be shorter, but some servers compress such an answer a second time. */
export const zipped = (bytes: Buffer, seconds: number) => new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/gzip", ...shared(seconds) } });
