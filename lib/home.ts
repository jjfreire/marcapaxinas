import "server-only";

import { and, asc, desc, eq, gt, gte, inArray, isNull, lt } from "drizzle-orm";

import { db } from "@/db";
import { books, members, progress } from "@/db/schema";
import type { Book } from "@/lib/data";

// Queries for home. Everything here is progress (who reads what and where
// they are), never content: no spoiler rule applies, and nothing a member
// wrote is read.

export type Reader = { id: string; name: string; avatar?: string | null; position: number };
export type HomeBook = Book & { pickerName: string | null; readers: Reader[] };

// `now` is the server's wall time ("YYYY-MM-DDTHH:mm", see currentWallTime).
export async function getHome(memberId: string, now: string) {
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

  const ids = [...new Set([...mine.map((r) => r.book.id), ...monthBooks.map((b) => b.id)])];
  const [rows, people] = await Promise.all([
    ids.length
      ? db
          .select({
            bookId: progress.bookId,
            id: members.id,
            name: members.name,
            avatar: members.avatar,
            position: progress.position,
          })
          .from(progress)
          .innerJoin(members, and(eq(members.id, progress.memberId), isNull(members.removedAt)))
          .where(and(inArray(progress.bookId, ids), isNull(progress.leftAt)))
          .orderBy(asc(members.name))
      : [],
    db.select({ id: members.id, name: members.name }).from(members),
  ]);

  const withReaders = (book: Book): HomeBook => ({
    ...book,
    pickerName: people.find((p) => p.id === book.pickedBy)?.name ?? null,
    readers: rows
      .filter((r) => r.bookId === book.id)
      .map(({ id, name, avatar, position }) => ({ id, name, avatar, position })),
  });

  return {
    hasBooks: total > 0,
    reading: mine.map((r) => ({ ...withReaders(r.book), position: r.position })),
    finished: done
      .map((r) => r.book)
      // Compared by day, not minute: meetingAt is the club's wall time and
      // `now` the server's (UTC on Vercel), so the card stays through the
      // meetup's whole day in any time zone.
      .filter((b) => (b.meetingAt ? b.meetingAt.slice(0, 10) >= now.slice(0, 10) : b.month >= month)),
    // This month's books I don't read (never joined, or left).
    toJoin: monthBooks.filter((b) => !rows.some((r) => r.bookId === b.id && r.id === memberId)).map(withReaders),
    thisMonthCount: monthBooks.length,
    next: next ?? null,
  };
}
