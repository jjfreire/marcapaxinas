"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { books, notifications, progress, spoilerPeeks } from "@/db/schema";
import { getCurrentMember } from "@/lib/auth";
import { rejoinedAt } from "@/lib/club-reading";

const schema = z.object({
  bookId: z.uuid(),
  position: z.coerce.number().int().min(0),
});

export async function setProgress(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { bookId, position } = parsed.data;

  const [book] = await db.select({ length: books.length }).from(books).where(eq(books.id, bookId));
  if (!book || position > book.length) return;
  const [before] = await db
    .select({ position: progress.position })
    .from(progress)
    .where(and(eq(progress.memberId, member.id), eq(progress.bookId, bookId)));

  const now = new Date();
  // Reaching the end stamps when (my shelf orders by it); already there
  // keeps the first date (if any), and going back clears it.
  const finishedAt =
    position < book.length
      ? null
      : before && before.position >= book.length
        ? sql`coalesce(${progress.finishedAt}, ${Math.floor(now.getTime() / 1000)})`
        : now;
  await db
    .insert(progress)
    .values({ memberId: member.id, bookId, position, finishedAt: position < book.length ? null : now })
    .onConflictDoUpdate({
      target: [progress.memberId, progress.bookId],
      // Marking progress also (re)joins the book (rejoining counts as now).
      set: { position, updatedAt: now, leftAt: null, finishedAt, joinedAt: await rejoinedAt(bookId, now) },
    });
  // Moving back: an unread "N new in X" may count things now ahead of
  // the reader, so it goes (the "new" marks on the book still show).
  if (before && position < before.position) {
    await db
      .delete(notifications)
      .where(
        and(
          eq(notifications.memberId, member.id),
          eq(notifications.collapseKey, `news:${bookId}`),
          isNull(notifications.readAt),
        ),
      );
  }
  // A reader is behind their own progress again (see books/reading.ts).
  await db
    .delete(spoilerPeeks)
    .where(and(eq(spoilerPeeks.memberId, member.id), eq(spoilerPeeks.bookId, bookId)));
  refresh();
}
