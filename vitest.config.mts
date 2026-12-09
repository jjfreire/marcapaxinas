import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Unit tests for the pure logic (dates, phases, the spoiler rule), in
// `pnpm check`. The e2e suite (Playwright, tests/e2e/) covers the flows.
// `server-only` throws outside React Server, so tests get an empty
// module; modules that import db/ get an in-memory database (nothing is
// queried: only pure functions are tested here).
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: fileURLToPath(new URL("./", import.meta.url)) },
      { find: "server-only", replacement: fileURLToPath(new URL("./tests/unit/server-only.ts", import.meta.url)) },
    ],
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    env: { DATABASE_URL: "file::memory:" },
  },
});
