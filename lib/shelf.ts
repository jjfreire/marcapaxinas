import "server-only";

import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import { books, members, progress } from "@/db/schema";

// Books with how many readers each (joined, not left, still in the club),
// newest month first.
export async function listBooksWithReaders() {
  return db
    .select({
      id: books.id,
      title: books.title,
      author: books.author,
      month: books.month,
      length: books.length,
      anchorUnit: books.anchorUnit,
      readers: count(members.id),
    })
    .from(books)
    .leftJoin(progress, and(eq(progress.bookId, books.id), isNull(progress.leftAt)))
    .leftJoin(members, and(eq(members.id, progress.memberId), isNull(members.removedAt)))
    .groupBy(books.id)
    .orderBy(desc(books.month), asc(books.createdAt));
}

// Where `memberId` is on each book they read (joined, not left).
export async function getMyPositions(memberId: string) {
  const rows = await db
    .select({ bookId: progress.bookId, position: progress.position })
    .from(progress)
    .where(and(eq(progress.memberId, memberId), isNull(progress.leftAt)));
  return new Map(rows.map((r) => [r.bookId, r.position]));
}

// Every member still in the club, and where each one is on the books of `month` they read.
// Positions are progress, not content: no spoiler rule applies.
export async function getClubBoard(month: string) {
  const [people, monthBooks] = await Promise.all([
    db.select().from(members).where(isNull(members.removedAt)).orderBy(asc(members.name)),
    db
      .select({ id: books.id, title: books.title, anchorUnit: books.anchorUnit, length: books.length })
      .from(books)
      .where(eq(books.month, month))
      .orderBy(asc(books.createdAt)),
  ]);
  const rows = monthBooks.length
    ? await db
        .select({ memberId: progress.memberId, bookId: progress.bookId, position: progress.position })
        .from(progress)
        .where(
          and(
            inArray(
              progress.bookId,
              monthBooks.map((b) => b.id),
            ),
            isNull(progress.leftAt),
          ),
        )
    : [];
  return people.map((member) => ({
    member,
    reading: monthBooks.flatMap((book) => {
      const row = rows.find((r) => r.memberId === member.id && r.bookId === book.id);
      return row ? [{ book, position: row.position }] : [];
    }),
  }));
}
