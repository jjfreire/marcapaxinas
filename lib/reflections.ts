import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { members, reflections } from "@/db/schema";
import type { Author } from "@/lib/discussion";
import { atEnd } from "@/lib/spoilers";

// Final reflections (decided 2026-11-27). They're about the whole book: a
// member reads them only once their progress is at its end (finished, or
// seeing it all). Before that, only how many there are, like the "more
// ahead" counts. Filtered here, in the query.

export type ReflectionView = { id: string; author: Author; body: string; createdAt: Date; editedAt: Date | null };

export async function listReflections(book: { id: string; length: number }, viewerProgress: number) {
  if (!atEnd(viewerProgress, book.length)) return [];
  return db
    .select({
      id: reflections.id,
      body: reflections.body,
      createdAt: reflections.createdAt,
      editedAt: reflections.editedAt,
      author: { id: members.id, name: members.name, avatar: members.avatar },
    })
    .from(reflections)
    .innerJoin(members, eq(members.id, reflections.memberId))
    .where(eq(reflections.bookId, book.id))
    .orderBy(asc(reflections.createdAt));
}

export async function countReflections(bookId: string) {
  return db.$count(reflections, eq(reflections.bookId, bookId));
}

export async function hasReflection(bookId: string, memberId: string) {
  return (await db.$count(reflections, and(eq(reflections.bookId, bookId), eq(reflections.memberId, memberId)))) > 0;
}

// Which of these books the member has left a reflection on.
export async function reflectedBooks(memberId: string, bookIds: string[]) {
  if (bookIds.length === 0) return new Set<string>();
  const rows = await db
    .select({ bookId: reflections.bookId })
    .from(reflections)
    .where(and(eq(reflections.memberId, memberId), inArray(reflections.bookId, bookIds)));
  return new Set(rows.map((r) => r.bookId));
}
