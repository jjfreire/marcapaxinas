"use server";

import { after } from "next/server";

import { getCurrentMember } from "@/lib/auth";
import { markInboxRead } from "@/lib/inbox";
import { runDue } from "@/lib/notify-due";

// Opening the bell marks everything in it as read (decided 2026-11-27).
export async function markAllRead() {
  const member = await getCurrentMember();
  if (member) await markInboxRead(member.id, new Date());
}

// Called by every member page once it shows (DueTick): notifications from
// the clock (a vote changing phase, the morning's reminders) go out after
// this response, never while a page renders.
export async function tick() {
  if (!(await getCurrentMember())) return;
  after(() => runDue().catch(() => {}));
}
