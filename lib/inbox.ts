import "server-only";

import { and, desc, eq, gt, isNull, lte } from "drizzle-orm";

import { db } from "@/db";
import { notifications } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { notificationText, type Params } from "@/lib/notify-text";

const KEEP_MS = 30 * 24 * 3600 * 1000;

// The bell: a member's notifications from the last 30 days, newest first,
// worded in the language being viewed.
export async function listInbox(memberId: string, dict: Dictionary, locale: Locale, now: Date) {
  const rows = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.memberId, memberId), gt(notifications.updatedAt, new Date(now.getTime() - KEEP_MS))))
    .orderBy(desc(notifications.updatedAt))
    .limit(50);
  return rows.map((r) => ({
    id: r.id,
    text: notificationText(dict, locale, r.kind, JSON.parse(r.params) as Params, r.count),
    href: `/${locale}${r.href}`,
    at: r.updatedAt.getTime(),
    unread: r.readAt === null,
  }));
}

// Up to `upTo`, when the bell was rendered: what arrived since wasn't
// shown, so it stays unread.
export async function markInboxRead(memberId: string, now: Date, upTo: Date) {
  await db
    .update(notifications)
    .set({ readAt: now })
    .where(and(eq(notifications.memberId, memberId), isNull(notifications.readAt), lte(notifications.updatedAt, upTo)));
}
