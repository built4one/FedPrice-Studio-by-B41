import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  // "server-only" throws outside a server bundle, so tests get an empty stand-in.
  resolve: { alias: { "@": at("./src"), "server-only": at("./tests/empty.ts") } },
  test: { include: ["tests/**/*.test.ts"], server: { deps: { inline: [/better-auth/] } } },
});
