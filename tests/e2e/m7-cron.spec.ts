// M7: /api/cron with CRON_SECRET set (as on this test server, and on
// Vercel when configured) runs only for a call that carries it.

import { expect, test } from "@playwright/test";

import { BASE_URL, runCron } from "./fixtures";

test("the clock's address answers only to its secret", async () => {
  expect((await fetch(`${BASE_URL}/api/cron`)).status).toBe(401);
  expect((await fetch(`${BASE_URL}/api/cron`, { headers: { authorization: "Bearer wrong" } })).status).toBe(401);
  expect(await runCron()).toBe(200);
});
