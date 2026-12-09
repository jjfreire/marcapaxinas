"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { books, notifications, progress, spoilerPeeks } from "@/db/schema";
import { dictionaries } from "@/i18n/all";
import { defaultLocale, locales } from "@/i18n/config";
import { getCurrentMember } from "@/lib/auth";
import { rejoinedAt } from "@/lib/club-reading";
import { countUnlocked, unlockNotice, type UnlockNotice } from "@/lib/unlock";
import { effectiveProgress } from "@/lib/spoilers";

const schema = z.object({
  bookId: z.uuid(),
  position: z.coerce.number().int().min(0),
  // Only for the notice's language: a form without it still saves.
  lang: z.enum(locales).catch(defaultLocale),
});

// Returns the unlock notice (PLAN.md, 2026-11-27) when moving forward made
// something by others visible: counts and where, never content.
export async function setProgress(formData: FormData): Promise<UnlockNotice | null> {
  const member = await getCurrentMember();
  if (!member) return null;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return null;
  const { bookId, position, lang } = parsed.data;

  const [book] = await db
    .select({ id: books.id, length: books.length, anchorUnit: books.anchorUnit })
    .from(books)
    .where(eq(books.id, bookId));
  if (!book || position > book.length) return null;
  const [[before], peeks] = await Promise.all([
    db
      .select({ position: progress.position, leftAt: progress.leftAt })
      .from(progress)
      .where(and(eq(progress.memberId, member.id), eq(progress.bookId, bookId))),
    db.$count(spoilerPeeks, and(eq(spoilerPeeks.memberId, member.id), eq(spoilerPeeks.bookId, bookId))),
  ]);
  // What they saw until now: their progress, or the whole book if they
  // weren't reading it and chose to see it all (as getReading()).
  const peeking = peeks > 0 && (!before || before.leftAt !== null);
  const sawUpTo = effectiveProgress(book, { position: before?.position ?? 0, peeking });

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
  const unlocked = await countUnlocked(book, member.id, sawUpTo, position);
  refresh();
  return unlocked && unlockNotice(dictionaries[lang], lang, book, unlocked);
}
