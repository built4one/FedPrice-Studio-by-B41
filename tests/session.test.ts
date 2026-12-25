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
