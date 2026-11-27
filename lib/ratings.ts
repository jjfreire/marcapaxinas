import "server-only";

import { and, avg, count, eq, inArray, isNotNull } from "drizzle-orm";

import { db } from "@/db";
import { books, ratings } from "@/db/schema";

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
