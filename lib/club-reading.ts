import "server-only";

import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";

import { type Db, db } from "@/db";
import { books, members, progress } from "@/db/schema";
import { getClub } from "@/lib/data";
import { nextMonth } from "@/lib/format";
import { wallToInstant } from "@/lib/zoned";

// A book is a club reading only if at least 2 members read it at the same
// time, in its month (decided 2026-11-27): a book with a single reader
// isn't a club. "In its month" means joined by the end of its month, in
// the club's time zone. A book whose month ended with fewer isn't on the
// club's shelf and has no club rating; it stays on its reader's shelf.

export const CLUB_MIN_READERS = 2;

// A book of this month with readers but too few to be a club reading yet:
// home says so, to invite someone else to join it.
export const isLonely = (readers: number) => readers > 0 && readers < CLUB_MIN_READERS;

// The first instant of `month` ("YYYY-MM") in `zone`.
export function monthStartsAt(month: string, zone: string): Date {
  return wallToInstant(`${month}-01T00:00`, zone) ?? new Date(`${month}-01T00:00:00Z`);
}

// The first instant after `month` ("YYYY-MM") in `zone`.
export function monthEndsAt(month: string, zone: string): Date {
  const next = nextMonth(month);
  return wallToInstant(`${next}-01T00:00`, zone) ?? new Date(`${next}-01T00:00:00Z`);
}

type BookRef = { id: string; month: string };

// The two rules on a progress row already read, for callers that read
// many books at once. `end`: monthEndsAt(book.month, zone).
// A club reader: joined by the end of the month and didn't leave before.
export const readWithClub = (r: { joinedAt: Date; leftAt: Date | null }, end: Date) =>
  r.joinedAt < end && (!r.leftAt || r.leftAt >= end);
// A club rater: a club reader who still reads it and is still a member.
export const ratesWithClub = (r: { joinedAt: Date; leftAt: Date | null; removedAt: Date | null }, end: Date) =>
  r.joinedAt < end && r.leftAt === null && r.removedAt === null;
// Helpers take a `Db`: the rating actions re-check the club's readers
// inside their write transaction.

// Who read each book with the club: joined by the end of its month and
// didn't leave before it ended (removed members included: they read it
// then). Positions and who reads what are not content.
export async function clubReadersOf(list: BookRef[], zone: string, conn: Db = db): Promise<Map<string, string[]>> {
  const out = new Map(list.map((b) => [b.id, [] as string[]]));
  if (list.length === 0) return out;
  const rows = await conn
    .select({ bookId: progress.bookId, memberId: progress.memberId, joinedAt: progress.joinedAt, leftAt: progress.leftAt })
    .from(progress)
    .where(inArray(progress.bookId, list.map((b) => b.id)));
  const ends = new Map(list.map((b) => [b.id, monthEndsAt(b.month, zone)]));
  for (const r of rows) {
    if (readWithClub(r, ends.get(r.bookId)!)) out.get(r.bookId)!.push(r.memberId);
  }
  return out;
}

// Whether each book counts as read by the club (or, while its month
// runs, already has enough readers to).
export async function clubReadings(list: BookRef[], zone: string, conn: Db = db): Promise<Map<string, boolean>> {
  const readers = await clubReadersOf(list, zone, conn);
  return new Map([...readers].map(([id, ids]) => [id, ids.length >= CLUB_MIN_READERS]));
}

// The club readers who still read the book and are still in the club:
// whose blind ratings the reveal waits for.
export async function clubRaters(book: BookRef, zone: string, conn: Db = db): Promise<string[]> {
  const end = monthEndsAt(book.month, zone);
  const rows = await conn
    .select({ id: progress.memberId })
    .from(progress)
    .innerJoin(members, and(eq(members.id, progress.memberId), isNull(members.removedAt)))
    .where(and(eq(progress.bookId, book.id), lt(progress.joinedAt, end), isNull(progress.leftAt)));
  return rows.map((r) => r.id);
}

// `joined_at` for an upsert that (re)joins `bookId`: rejoining after
// leaving within the book's month counts as joining now (decided
// 2026-11-27), or someone who left in October and came back in December
// would count as an October reader. Someone who left after the month
// ended had read it with the club, and keeps counting.
export async function rejoinedAt(bookId: string, now: Date) {
  const [[book], clubRow] = await Promise.all([
    db.select({ month: books.month }).from(books).where(eq(books.id, bookId)),
    getClub(),
  ]);
  const seconds = (d: Date) => Math.floor(d.getTime() / 1000);
  if (!book) return sql`${progress.joinedAt}`;
  const end = seconds(monthEndsAt(book.month, clubRow?.timeZone ?? "UTC"));
  return sql`CASE WHEN ${progress.leftAt} IS NOT NULL AND ${progress.leftAt} < ${end} THEN ${seconds(now)} ELSE ${progress.joinedAt} END`;
}

// When a club reading's blind ratings reveal by themselves (decided
// 2026-12-02): at the book's meetup (its wall time in the club's zone),
// or, without one, at the end of the month after the book's month. It
// follows the meetup when that changes. `day` is the date the club reads
// ("YYYY-MM-DD"): the meetup's, or the last day of that next month.
export type RatingDeadline = { at: Date; day: string; meetup: boolean };

export function ratingDeadline(book: { month: string; meetingAt: string | null }, zone: string): RatingDeadline {
  const meetupAt = book.meetingAt ? wallToInstant(book.meetingAt, zone) : null;
  if (book.meetingAt && meetupAt) return { at: meetupAt, day: book.meetingAt.slice(0, 10), meetup: true };
  const month = nextMonth(book.month);
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { at: monthEndsAt(month, zone), day: `${month}-${String(last).padStart(2, "0")}`, meetup: false };
}
