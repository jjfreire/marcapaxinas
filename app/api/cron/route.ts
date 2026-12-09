import { createHash, timingSafeEqual } from "node:crypto";

import { lt } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { notificationEvents } from "@/db/schema";
import { runDue } from "@/lib/notify-due";

// The daily reminders and any vote phase change nobody's visit has
// triggered yet: Vercel calls it every morning (vercel.json). A Docker
// server runs the same clock by itself (instrumentation.ts), so there it
// doesn't exist unless CRON_SECRET is set (docs/deploy.md).
//
// With CRON_SECRET set (Vercel sends it by itself as a bearer token),
// only a call that carries it runs, every time. Without it, anyone may
// call it, which is harmless (every send is claimed or deduplicated), but
// it runs at most every FORCED_GAP_MS so it can't be used to load the
// database. The last open run is kept in the database, not in memory:
// on Vercel every cold instance would start with a clean slate.
const FORCED_GAP_MS = 5 * 60_000;
const OPEN_RUN_KEY = "cron:open";

const sameSecret = (given: string, expected: string) =>
  timingSafeEqual(createHash("sha256").update(given).digest(), createHash("sha256").update(expected).digest());

// Claims the open run: true when the last one is older than the gap (or
// there was none). One statement, so two calls at once can't both win.
async function claimOpenRun(now: Date): Promise<boolean> {
  const won = await db
    .insert(notificationEvents)
    .values({ key: OPEN_RUN_KEY, createdAt: now })
    .onConflictDoUpdate({
      target: notificationEvents.key,
      set: { createdAt: now },
      setWhere: lt(notificationEvents.createdAt, new Date(now.getTime() - FORCED_GAP_MS)),
    })
    .returning({ key: notificationEvents.key });
  return won.length > 0;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!process.env.VERCEL && !secret) return new Response(null, { status: 404 });
  if (secret && !sameSecret(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return new Response(null, { status: 401 });
  }
  await connection();
  const now = new Date();
  if (!secret && !(await claimOpenRun(now))) return Response.json({ ok: true, skipped: true });
  await runDue(now, { force: true });
  return Response.json({ ok: true });
}
