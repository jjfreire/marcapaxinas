import "server-only";

import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { books, club, members, progress } from "@/db/schema";
import type { TimelineReader } from "@/components/timeline-view";
import { byName } from "@/lib/format";
import { instantToWall } from "@/lib/zoned";

// Everything but the push keys, which only lib/push.ts reads: the club
// row goes into every page's context.
const clubFields = {
  id: club.id,
  name: club.name,
  anchorUnit: club.anchorUnit,
  editWindowMinutes: club.editWindowMinutes,
  booksAddedBy: club.booksAddedBy,
  timeZone: club.timeZone,
  createdAt: club.createdAt,
};
export type Club = { [K in keyof typeof clubFields]: (typeof club.$inferSelect)[K] };
export type Book = typeof books.$inferSelect;

export async function getClub(): Promise<Club | null> {
  const [row] = await db.select(clubFields).from(club).limit(1);
  return row ?? null;
}

// Members still in the club: removed ones keep their row (and their name
// on what they wrote) but are never listed or counted.
export async function countMembers(): Promise<number> {
  return db.$count(members, isNull(members.removedAt));
}

// `keep` is listed even if removed: the member a book already names as
// its picker, so editing the book doesn't silently drop them.
export async function listMembers(locale: string, keep?: string | null) {
  const active = isNull(members.removedAt);
  const rows = await db
    .select()
    .from(members)
    .where(keep ? or(active, eq(members.id, keep)) : active);
  return rows.sort(byName(locale));
}

// Names by id, removed members included: their name stays on what they
// did (picking a book).
export async function namesOf(ids: (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id) => id !== null))];
  if (wanted.length === 0) return new Map();
  const rows = await db.select({ id: members.id, name: members.name }).from(members).where(inArray(members.id, wanted));
  return new Map(rows.map((r) => [r.id, r.name]));
}

// Each book's readers (joined, not left, still in the club) and where
// they are, by name: the faces on Home's and the Club's cards. Progress,
// not content: no spoiler rule applies.
export async function readersByBook(bookIds: string[], locale: string): Promise<Map<string, TimelineReader[]>> {
  const out = new Map<string, TimelineReader[]>();
  if (bookIds.length === 0) return out;
  const rows = await db
    .select({
      bookId: progress.bookId,
      id: members.id,
      name: members.name,
      avatar: members.avatar,
      position: progress.position,
    })
    .from(progress)
    .innerJoin(members, and(eq(members.id, progress.memberId), isNull(members.removedAt)))
    .where(and(inArray(progress.bookId, bookIds), isNull(progress.leftAt)));
  for (const { bookId, ...reader } of rows.sort(byName(locale))) {
    out.set(bookId, [...(out.get(bookId) ?? []), reader]);
  }
  return out;
}

// "Now" in a render or an action: the one way to read the clock. Reading
// it makes a render request-time (Cache Components), hence connection()
// first.
export async function renderNow(): Promise<Date> {
  await connection();
  return new Date();
}

// "YYYY-MM-DDTHH:mm" now, in the club's time zone: the same shape as a
// book's meetingAt (the club's wall time), so the two compare as strings.
// Never the server's zone: that is UTC on Vercel and in Docker, so on the
// 1st "this month" was still last month until 01:00 in Madrid.
export async function currentWallTime(timeZone: string): Promise<string> {
  return instantToWall(await renderNow(), timeZone);
}

// "YYYY-MM" for today, in the club's time zone.
export async function currentMonth(timeZone: string): Promise<string> {
  return (await currentWallTime(timeZone)).slice(0, 7);
}

