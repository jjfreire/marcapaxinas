import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { books, progress, ratings } from "@/db/schema";
import { CLUB_MIN_READERS, clubRaters, clubReadersOf } from "@/lib/club-reading";

type Db = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

// Where a book's rating stands for one member (M6, decided 2026-11-27).
// Only their own score leaves this function: before the reveal nobody
// sees anyone else's, nor an average; after it, only the averages
// (lib/ratings.ts) and how many there are.
export type RatingState = {
  bookId: string;
  revealed: boolean;
  // Club raters (still reading, still in the club) and how many of them
  // have rated: what the reveal waits for.
  raters: number;
  rated: number;
  // Club ratings stored, whoever gave them (an admin can reveal once
  // there is one).
  clubRatings: number;
  // The member's own score, and whether it is a later reading's.
  mine: { score: number; later: boolean } | null;
  // What the member can do now: rate blind with the club, rate as a
  // later reading (after the reveal, once finished), or nothing.
  canRate: "club" | "later" | null;
  // Reads the book (joined, not left) but hasn't finished it.
  readingUnfinished: boolean;
};

// Null when the book isn't a club reading (fewer than 2 readers joined by
// the end of its month): it has no club rating, so no rating block.
// `conn` is a transaction in the actions, which re-check all of it there.
export async function ratingState(
  bookId: string,
  memberId: string,
  zone: string,
  conn: Db = db,
): Promise<RatingState | null> {
  const [book] = await conn
    .select({ id: books.id, month: books.month, length: books.length, revealedAt: books.ratingsRevealedAt })
    .from(books)
    .where(eq(books.id, bookId));
  if (!book) return null;
  const readers = (await clubReadersOf([book], zone, conn)).get(book.id) ?? [];
  if (readers.length < CLUB_MIN_READERS) return null;
  // One after another: `conn` may be a transaction.
  const raters = await clubRaters(book, zone, conn);
  const rows = await conn
    .select({ memberId: ratings.memberId, score: ratings.score, later: ratings.later })
    .from(ratings)
    .where(eq(ratings.bookId, book.id));
  const [reading] = await conn
    .select({ position: progress.position, leftAt: progress.leftAt })
    .from(progress)
    .where(and(eq(progress.bookId, book.id), eq(progress.memberId, memberId)));
  const revealed = book.revealedAt !== null;
  const club = rows.filter((r) => !r.later);
  const clubIds = new Set(club.map((r) => r.memberId));
  const own = rows.find((r) => r.memberId === memberId);
  const isReader = !!reading && reading.leftAt === null;
  const finished = isReader && reading.position >= book.length;
  const canRate = !revealed
    ? raters.includes(memberId)
      ? "club"
      : null
    : // After the reveal the club's ratings are fixed; anyone who reads
      // it and finished it rates as a later reading (a club rater who
      // never rated too).
      finished && !(own && !own.later)
      ? "later"
      : null;
  return {
    bookId: book.id,
    revealed,
    raters: raters.length,
    rated: raters.filter((id) => clubIds.has(id)).length,
    clubRatings: club.length,
    mine: own ? { score: own.score, later: own.later } : null,
    canRate,
    readingUnfinished: isReader && !finished,
  };
}
