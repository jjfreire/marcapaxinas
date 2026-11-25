import "server-only";

import { and, asc, desc, eq, gt, lte } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { books, club, members, progress } from "@/db/schema";

export type Club = typeof club.$inferSelect;
export type Book = typeof books.$inferSelect;

export async function getClub(): Promise<Club | null> {
  const [row] = await db.select().from(club).limit(1);
  return row ?? null;
}

export async function countMembers(): Promise<number> {
  return db.$count(members);
}

export async function listMembers() {
  return db.select().from(members).orderBy(asc(members.name));
}

// "YYYY-MM" for today, in the server's time zone. Reads the clock, so it
// marks the render as request-time.
export async function currentMonth(): Promise<string> {
  await connection();
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

// The book being read: the latest one whose month has started. Before
// the first month starts, the next one.
export async function getCurrentBook(): Promise<Book | null> {
  const month = await currentMonth();
  const [started] = await db
    .select()
    .from(books)
    .where(lte(books.month, month))
    .orderBy(desc(books.month), desc(books.createdAt))
    .limit(1);
  if (started) return started;
  const [next] = await db
    .select()
    .from(books)
    .where(gt(books.month, month))
    .orderBy(asc(books.month), asc(books.createdAt))
    .limit(1);
  return next ?? null;
}

export async function getNextBook(after: Book): Promise<Book | null> {
  const [next] = await db
    .select()
    .from(books)
    .where(gt(books.month, after.month))
    .orderBy(asc(books.month), asc(books.createdAt))
    .limit(1);
  return next ?? null;
}

// Every member with their position on the book (0 if they haven't
// marked any), furthest first.
export async function getProgressBoard(bookId: string) {
  const rows = await db
    .select({
      id: members.id,
      name: members.name,
      avatar: members.avatar,
      position: progress.position,
    })
    .from(members)
    .leftJoin(progress, and(eq(progress.memberId, members.id), eq(progress.bookId, bookId)))
    .orderBy(desc(progress.position), asc(members.name));
  return rows.map((row) => ({ ...row, position: row.position ?? 0 }));
}
