import { defineConfig } from "@playwright/test";

import { E2E_CRON_SECRET, E2E_INVITE_CODE } from "./tests/e2e/server-env";

// E2E_PORT lets several worktrees run the suite at once.
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  // The tests share one club and run in order.
  workers: 1,
  fullyParallel: false,
  // On CI, also an HTML report (uploaded when a run fails).
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Uses the installed Chrome: no browser download needed.
    channel: "chrome",
    locale: "es-ES",
    trace: "retain-on-failure",
  },
  webServer: {
    // A fresh database on every run, against a production build.
    // `rm -rf .next`: Turbopack's build cache once served stale CSS.
    command: `rm -f data/e2e.db data/e2e.db-wal data/e2e.db-shm && pnpm db:migrate && rm -rf .next && pnpm build && pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/es`,
    timeout: 240_000,
    reuseExistingServer: false,
    // The push test runs a fake push service on https://localhost with a
    // self-signed certificate made when the test starts
    // (tests/e2e/self-signed.ts): only this
    // test server accepts it.
    // CRON_SECRET: /api/cron exists outside Vercel only with one, and then
    // runs on every call that carries it (fixtures.ts, runCron).
    env: {
      DATABASE_URL: "file:./data/e2e.db",
      INVITE_CODE: E2E_INVITE_CODE,
      NODE_TLS_REJECT_UNAUTHORIZED: "0",
      PUSH_TEST_HOSTS: "localhost",
      CRON_SECRET: E2E_CRON_SECRET,
    },
  },
});
