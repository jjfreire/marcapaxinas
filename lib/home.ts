import "server-only";

import { and, asc, desc, eq, gt, gte, isNull, lt } from "drizzle-orm";

import { db } from "@/db";
import { books, progress } from "@/db/schema";
import type { TimelineReader } from "@/components/timeline-view";
import { type Book, namesOf, readersByBook } from "@/lib/data";

// Queries for home. Everything here is progress (who reads what and where
// they are), never content: no spoiler rule applies, and nothing a member
// wrote is read.

// Each card's readers, as its timeline draws them.
export type HomeBook = Book & { pickerName: string | null; readers: TimelineReader[] };

// `now` is the club's wall time ("YYYY-MM-DDTHH:mm", see currentWallTime).
export async function getHome(memberId: string, now: string, locale: string) {
  const month = now.slice(0, 7);
  const [total, mine, done, monthBooks, [next]] = await Promise.all([
    db.$count(books),
    // Books I read (joined, not left) and haven't finished, any month.
    db
      .select({ book: books, position: progress.position })
      .from(progress)
      .innerJoin(books, eq(books.id, progress.bookId))
      .where(and(eq(progress.memberId, memberId), isNull(progress.leftAt), lt(progress.position, books.length)))
      .orderBy(desc(books.month), asc(books.createdAt)),
    // Books I finished, still on home until their meetup has passed (or,
    // without a meetup, until their month is over), decided 2026-11-25:
    // whoever finishes early still needs to see when and where you meet.
    db
      .select({ book: books })
      .from(progress)
      .innerJoin(books, eq(books.id, progress.bookId))
      .where(and(eq(progress.memberId, memberId), isNull(progress.leftAt), gte(progress.position, books.length)))
      .orderBy(desc(books.month), asc(books.createdAt)),
    db.select().from(books).where(eq(books.month, month)).orderBy(asc(books.createdAt)),
    db
      .select({ title: books.title, month: books.month })
      .from(books)
      .where(gt(books.month, month))
      .orderBy(asc(books.month), asc(books.createdAt))
      .limit(1),
  ]);

  const all = [...mine.map((r) => r.book), ...monthBooks];
  const [readers, pickers] = await Promise.all([
    readersByBook([...new Set(all.map((b) => b.id))], locale),
    namesOf(all.map((b) => b.pickedBy)),
  ]);

  const withReaders = (book: Book): HomeBook => ({
    ...book,
    pickerName: book.pickedBy ? (pickers.get(book.pickedBy) ?? null) : null,
    readers: readers.get(book.id) ?? [],
  });

  return {
    hasBooks: total > 0,
    reading: mine.map((r) => ({ ...withReaders(r.book), position: r.position })),
    finished: done
      .map((r) => r.book)
      // Compared by day, not minute: the card stays through the meetup's
      // whole day (both are the club's wall time).
      .filter((b) => (b.meetingAt ? b.meetingAt.slice(0, 10) >= now.slice(0, 10) : b.month >= month)),
    // This month's books I don't read (never joined, or left).
    toJoin: monthBooks.filter((b) => !readers.get(b.id)?.some((r) => r.id === memberId)).map(withReaders),
    thisMonthCount: monthBooks.length,
    next: next ?? null,
  };
}
