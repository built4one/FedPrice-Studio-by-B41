import { expect, it, vi } from "vitest";

const headers = vi.fn(async () => new Headers());
vi.mock("next/headers", () => ({ headers }));

it("reads the request before deciding nobody is signed in, so no page is built once and frozen for everyone", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("FEDPRICE_LOCAL_DB", "");
  vi.resetModules();
  const { accountsReady, currentMember } = await import("@/lib/server/session");
  expect([accountsReady, await currentMember(), headers.mock.calls.length]).toEqual([false, null, 1]);
  vi.unstubAllEnvs();
});

it("shows visitors the public pages without asking the database, even when the database is down", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("DATABASE_URL", "postgresql://nobody:x@127.0.0.1:1/none");
  vi.stubEnv("BETTER_AUTH_SECRET", "a-secret-for-this-test-only-0123456789");
  vi.resetModules();
  const { accountsReady, currentMember } = await import("@/lib/server/session");
  expect([accountsReady, await currentMember()]).toEqual([true, null]);
  vi.unstubAllEnvs();
});
