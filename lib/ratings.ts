import "server-only";

import { and, avg, count, eq, gte, inArray, isNotNull, isNull, lte } from "drizzle-orm";

import { db } from "@/db";
import { books, progress, ratings } from "@/db/schema";
import { CLUB_MIN_READERS, clubRaters, clubReadersOf } from "@/lib/club-reading";
import { instantToWall } from "@/lib/zoned";

// M6 ratings (decided 2026-11-27): the club's rating is the blind 1–10 of
// the readers who read it in its month, fixed when it is revealed. Late
// readers rate it too once they finish, shown apart. Nothing about the
// scores is shown before the reveal (how many have rated is fine).

export type Average = { average: number; count: number };
export type RatingSummary = { club: Average | null; later: Average | null };

// For books whose ratings are revealed: the club's average and the late
// readers'. Books not revealed yet are left out of the map.
export async function ratingSummaries(bookIds: string[]): Promise<Map<string, RatingSummary>> {
  const out = new Map<string, RatingSummary>();
  if (bookIds.length === 0) return out;
  const rows = await db
    .select({ bookId: ratings.bookId, later: ratings.later, average: avg(ratings.score), count: count() })
    .from(ratings)
    .innerJoin(books, eq(books.id, ratings.bookId))
    .where(and(inArray(ratings.bookId, bookIds), isNotNull(books.ratingsRevealedAt)))
    .groupBy(ratings.bookId, ratings.later);
  for (const r of rows) {
    const entry = out.get(r.bookId) ?? { club: null, later: null };
    const value = { average: Number(r.average), count: r.count };
    if (r.later) entry.later = value;
    else entry.club = value;
    out.set(r.bookId, entry);
  }
  return out;
}

// Who is still to rate a club reading blind (decided 2026-12-02): club
// raters who finished it and haven't rated, before the reveal, from the
// book's month on. Home invites them and the morning reminders remind
// them; nobody else is told who is missing. Books not revealed only;
// `finishedAt` for the reminder three days after finishing.
export type Waiting = { memberId: string; finishedAt: Date | null };

export async function waitingRaters(bookIds: string[], zone: string, now: Date): Promise<Map<string, Waiting[]>> {
  const out = new Map<string, Waiting[]>();
  if (bookIds.length === 0) return out;
  const month = instantToWall(now, zone).slice(0, 7);
  const list = await db
    .select({ id: books.id, month: books.month, length: books.length })
    .from(books)
    .where(and(inArray(books.id, bookIds), isNull(books.ratingsRevealedAt), lte(books.month, month)));
  const readers = await clubReadersOf(list, zone);
  for (const book of list) {
    if ((readers.get(book.id) ?? []).length < CLUB_MIN_READERS) continue;
    const [raters, rated, rows] = await Promise.all([
      clubRaters(book, zone),
      db.select({ id: ratings.memberId }).from(ratings).where(eq(ratings.bookId, book.id)),
      db
        .select({ memberId: progress.memberId, finishedAt: progress.finishedAt })
        .from(progress)
        .where(and(eq(progress.bookId, book.id), isNull(progress.leftAt), gte(progress.position, book.length))),
    ]);
    const done = new Set(rated.map((r) => r.id));
    const waiting = rows.filter((r) => raters.includes(r.memberId) && !done.has(r.memberId));
    if (waiting.length > 0) out.set(book.id, waiting);
  }
  return out;
}
