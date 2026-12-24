import "server-only";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { pool } from "./db";
import { sameHost } from "./origin";

const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const deployment = process.env.VERCEL_URL;
const baseURL = process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_ENV === "production" && production ? `https://${production}` : deployment ? `https://${deployment}` : `http://localhost:${process.env.PORT ?? 3000}`);

/** Sessions are signed with this. A hosted app refuses to run accounts without it. */
export const secretReady = Boolean(process.env.BETTER_AUTH_SECRET) || process.env.NODE_ENV !== "production";

export const auth = betterAuth({
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET ?? "local-development-only-secret-not-used-when-hosted",
  // One deployment can have several addresses: its own, the branch's, and a custom domain. A page may sign in to the
  // address it was loaded from. A page on any other site has a different Origin, which browsers don't let it change.
  trustedOrigins: (request) => {
    const origin = request?.headers.get("origin");
    return [baseURL, ...(origin && request && sameHost(origin, request) ? [origin] : [])];
  },
  database: pool,
  // Accounts are created in accounts.ts, together with their workspace.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10, maxPasswordLength: 128 },
  session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
  rateLimit: { enabled: process.env.NODE_ENV === "production", storage: "database", window: 60, max: 100, customRules: { "/sign-in/email": { window: 60, max: 8 } } },
  advanced: { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for"] } },
  plugins: [nextCookies()],
});
