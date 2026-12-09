import "server-only";

import { and, avg, count, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm";

import { db } from "@/db";
import { books, members, progress, ratings } from "@/db/schema";
import { CLUB_MIN_READERS, monthEndsAt, ratesWithClub, readWithClub } from "@/lib/club-reading";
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
  if (list.length === 0) return out;
  // Every book's readers and ratings in two queries, not three per book
  // (Home runs this on every visit).
  const ids = list.map((b) => b.id);
  const [rows, rated] = await Promise.all([
    db
      .select({
        bookId: progress.bookId,
        memberId: progress.memberId,
        joinedAt: progress.joinedAt,
        leftAt: progress.leftAt,
        position: progress.position,
        finishedAt: progress.finishedAt,
        removedAt: members.removedAt,
      })
      .from(progress)
      .innerJoin(members, eq(members.id, progress.memberId))
      .where(inArray(progress.bookId, ids)),
    db.select({ bookId: ratings.bookId, memberId: ratings.memberId }).from(ratings).where(inArray(ratings.bookId, ids)),
  ]);
  for (const book of list) {
    const end = monthEndsAt(book.month, zone);
    const mine = rows.filter((r) => r.bookId === book.id);
    if (mine.filter((r) => readWithClub(r, end)).length < CLUB_MIN_READERS) continue;
    const done = new Set(rated.filter((r) => r.bookId === book.id).map((r) => r.memberId));
    const waiting = mine
      .filter((r) => ratesWithClub(r, end) && r.position >= book.length && !done.has(r.memberId))
      .map(({ memberId, finishedAt }) => ({ memberId, finishedAt }));
    if (waiting.length > 0) out.set(book.id, waiting);
  }
  return out;
}
