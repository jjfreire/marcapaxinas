import "server-only";

import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { after } from "next/server";

import { db } from "@/db";
import { members, notificationEvents, notificationPrefs, notifications, progress } from "@/db/schema";
import { type Category, type Kind, notifyCategories, type Params, type Prefs } from "@/lib/notify-text";
import { type Outgoing, sendPush } from "@/lib/push";
import { reachedBy } from "@/lib/spoilers";

// M5 notifications (PLAN.md, 2026-11-27). Each one is stored for the bell
// and pushed to the member's devices, if the member wants that kind. What
// a notification says follows the spoiler rule (the callers below pick
// who may hear about what) and never includes anything anyone wrote.

const categoryOf: Record<Kind, Category> = {
  bookNews: "news",
  reply: "replies",
  voteOpened: "votes",
  votingStarted: "votes",
  voteResults: "votes",
  winnerConfirmed: "books",
  bookAdded: "books",
  meetupChanged: "meetups",
  meetupToday: "meetups",
  suggestTomorrow: "reminders",
  voteTomorrow: "reminders",
  progressStale: "reminders",
  clubQuiet: "reminders",
  ratingsRevealed: "books",
  rateFinished: "reminders",
  rateTomorrow: "reminders",
};

export type Notice = {
  kind: Kind;
  params: Params;
  href: string; // without the language: "/books/…"
  // Book news: while unread, one row per book that counts up.
  collapseKey?: string;
  // Reminders: at most once per member, claimed in notification_events
  // ("remind:…", kept a year), not by the notification itself, which goes
  // after 30 days while a reminder like "rate it" may still be due.
  dedupeKey?: string;
};

// Members still in the club who want this kind, among `ids`.
async function audience(ids: string[], category: Category) {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: members.id, wants: sql<number | null>`${notificationPrefs[category]}` })
    .from(members)
    .leftJoin(notificationPrefs, eq(notificationPrefs.memberId, members.id))
    .where(and(inArray(members.id, ids), isNull(members.removedAt)));
  return rows.filter((r) => r.wants === null || Number(r.wants) === 1).map((r) => r.id);
}

// Stores `notice` for each member who wants it and pushes it after the
// response (or right away, outside a request). Returns who got it. Never
// throws: what the member did (a note, a vote) is already saved, and a
// failed notification mustn't make it look like it wasn't.
export async function notify(memberIds: string[], notice: Notice): Promise<string[]> {
  try {
    return await store(memberIds, notice);
  } catch (error) {
    console.error("notify failed", notice.kind, error);
    return [];
  }
}

// For a notification whose recipients need a query first.
export async function quietly(task: () => Promise<unknown>) {
  try {
    await task();
  } catch (error) {
    console.error("notification failed", error);
  }
}

// The same, but failing loudly: for the clock's once-only events, which
// must be retried if they couldn't be stored.
export async function notifyOrThrow(memberIds: string[], notice: Notice): Promise<string[]> {
  return store(memberIds, notice);
}

// In a fixed number of queries whatever the audience (a whole club's
// notice was three or four per member).
async function store(memberIds: string[], notice: Notice) {
  let ids = await audience([...new Set(memberIds)], categoryOf[notice.kind]);
  const out: Outgoing[] = [];
  const now = new Date();
  const params = JSON.stringify(notice.params);
  // Book news: whoever has one unread for this book gets it counted up.
  if (notice.collapseKey && ids.length > 0) {
    const bumped = await db
      .update(notifications)
      .set({ count: sql`${notifications.count} + 1`, params, updatedAt: now })
      .where(
        and(
          inArray(notifications.memberId, ids),
          eq(notifications.collapseKey, notice.collapseKey),
          isNull(notifications.readAt),
        ),
      )
      .returning({ memberId: notifications.memberId, count: notifications.count });
    const done = new Set<string>();
    for (const row of bumped) {
      if (done.has(row.memberId)) continue;
      done.add(row.memberId);
      out.push({ memberId: row.memberId, ...notice, collapseKey: notice.collapseKey, count: row.count });
    }
    ids = ids.filter((id) => !done.has(id));
  }
  // Reminders: only those whose claim is new.
  const dedupeKey = (memberId: string) => notice.dedupeKey && `${notice.dedupeKey}:${memberId}`;
  let claims: string[] = [];
  if (notice.dedupeKey && ids.length > 0) {
    const claimed = await db
      .insert(notificationEvents)
      .values(ids.map((id) => ({ key: `remind:${dedupeKey(id)}` })))
      .onConflictDoNothing()
      .returning({ key: notificationEvents.key });
    claims = claimed.map((c) => c.key);
    const fresh = new Set(claims);
    ids = ids.filter((id) => fresh.has(`remind:${dedupeKey(id)}`));
  }
  if (ids.length > 0) {
    // Not one transaction (a caller may be inside one): if storing fails,
    // the claims are given back, so the clock's retry sends the reminder.
    const inserted = await db
      .insert(notifications)
      .values(
        ids.map((memberId) => ({
          memberId,
          kind: notice.kind,
          params,
          href: notice.href,
          collapseKey: notice.collapseKey,
          dedupeKey: dedupeKey(memberId),
          updatedAt: now,
        })),
      )
      .onConflictDoNothing()
      .returning({ memberId: notifications.memberId })
      .catch(async (error: unknown) => {
        if (claims.length > 0) await db.delete(notificationEvents).where(inArray(notificationEvents.key, claims));
        throw error;
      });
    for (const row of inserted) out.push({ memberId: row.memberId, ...notice, collapseKey: notice.collapseKey ?? null, count: 1 });
  }
  later(() => sendPush(out).catch((error) => console.error("push failed", notice.kind, error)));
  return out.map((o) => o.memberId);
}

// after() needs a request; the daily timer (Docker) has none. `task`
// logs its own failure.
function later(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    void task();
  }
}

// Readers of a book (joined, not left) who have reached `position`, but
// not `except`: who may hear that something was written there.
export async function readersAt(bookId: string, position: number, except: string[]) {
  const rows = await db
    .select({ id: progress.memberId })
    .from(progress)
    .where(and(eq(progress.bookId, bookId), isNull(progress.leftAt), reachedBy(progress.position, position)));
  return rows.map((r) => r.id).filter((id) => !except.includes(id));
}

export async function readersOf(bookId: string, except: string[]) {
  const rows = await db
    .select({ id: progress.memberId })
    .from(progress)
    .where(and(eq(progress.bookId, bookId), isNull(progress.leftAt)));
  return rows.map((r) => r.id).filter((id) => !except.includes(id));
}

export async function everyoneBut(except: string | null) {
  const rows = await db
    .select({ id: members.id })
    .from(members)
    .where(except ? and(isNull(members.removedAt), ne(members.id, except)) : isNull(members.removedAt));
  return rows.map((r) => r.id);
}

// Something was written at `position` of a book (a note or reply, a
// character, a take, a quote): its readers who have reached it hear
// "N new in X", one notification per book.
export async function notifyBookNews(
  book: { id: string; title: string },
  authorId: string,
  position: number,
  except: string[] = [],
) {
  await quietly(async () => {
    const to = await readersAt(book.id, position, [authorId, ...except]);
    await notify(to, {
      kind: "bookNews",
      params: { title: book.title },
      href: `/books/${book.id}`,
      collapseKey: `news:${book.id}`,
    });
  });
}

// What a member wants to hear about (no row: everything).
export async function getPrefs(memberId: string): Promise<Prefs> {
  const [row] = await db.select().from(notificationPrefs).where(eq(notificationPrefs.memberId, memberId));
  return Object.fromEntries(notifyCategories.map((c) => [c, row?.[c] ?? true])) as Prefs;
}
