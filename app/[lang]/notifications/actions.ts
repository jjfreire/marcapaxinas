"use server";

import { after } from "next/server";
import { z } from "zod";

import { getCurrentMember } from "@/lib/auth";
import { markInboxRead } from "@/lib/inbox";
import { runDue } from "@/lib/notify-due";

// Opening the bell marks everything in it as read (decided 2026-11-27).
export async function markAllRead(upTo: unknown) {
  const member = await getCurrentMember();
  const parsed = z.number().int().positive().safeParse(upTo);
  if (!member || !parsed.success) return;
  const now = new Date();
  await markInboxRead(member.id, now, new Date(Math.min(parsed.data, now.getTime())));
}

// Called by every member page once it shows (DueTick): notifications from
// the clock (a vote changing phase, the morning's reminders) go out after
// this response, never while a page renders.
export async function tick() {
  if (!(await getCurrentMember())) return;
  after(() => runDue().catch(() => {}));
}
