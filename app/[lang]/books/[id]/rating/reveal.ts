import "server-only";

import { and, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import { books, progress, ratings } from "@/db/schema";
import { CLUB_MIN_READERS, clubRaters, clubReadersOf } from "@/lib/club-reading";
import { getClub } from "@/lib/data";
import { notify, quietly } from "@/lib/notify";

import type { Db } from "./state";

// The automatic reveal (decided 2026-11-27): as soon as every club rater
// still reading has rated, with at least one score. Run inside the write
// transaction that may have completed it (the last score, someone leaving
// the book or the club). Returns whether it revealed the book now.
export async function revealIfAllRated(tx: Db, bookId: string, zone: string): Promise<boolean> {
  const [book] = await tx
    .select({ id: books.id, month: books.month })
    .from(books)
    .where(and(eq(books.id, bookId), isNull(books.ratingsRevealedAt)));
  if (!book) return false;
  const readers = (await clubReadersOf([book], zone, tx)).get(book.id) ?? [];
  if (readers.length < CLUB_MIN_READERS) return false;
  const raters = await clubRaters(book, zone, tx);
  const rows = await tx
    .select({ memberId: ratings.memberId })
    .from(ratings)
    .where(and(eq(ratings.bookId, book.id), eq(ratings.later, false)));
  if (rows.length === 0) return false;
  const rated = new Set(rows.map((r) => r.memberId));
  if (!raters.every((id) => rated.has(id))) return false;
  await tx.update(books).set({ ratingsRevealedAt: new Date() }).where(eq(books.id, book.id));
  return true;
}

// The book's readers (joined, not left) hear that its rating is out:
// the title only, never a score. `except`: the admin who revealed it.
export async function notifyRevealed(bookId: string, except: string | null) {
  await quietly(async () => {
    const [book] = await db.select({ id: books.id, title: books.title }).from(books).where(eq(books.id, bookId));
    if (!book) return;
    const rows = await db
      .select({ id: progress.memberId })
      .from(progress)
      .where(and(eq(progress.bookId, book.id), isNull(progress.leftAt)));
    await notify(
      rows.map((r) => r.id).filter((id) => id !== except),
      { kind: "ratingsRevealed", params: { title: book.title }, href: `/books/${book.id}` },
    );
  });
}

// Someone stopped being a club rater (left the book, was removed, left
// the club): the books still waiting for scores may now have them all.
// Pass the books to check, or the member whose books they are.
export async function recheckReveals(which: { bookIds: string[] } | { memberId: string }) {
  await quietly(async () => {
    const club = await getClub();
    if (!club) return;
    const bookIds =
      "bookIds" in which
        ? which.bookIds
        : (
            await db
              .select({ id: progress.bookId })
              .from(progress)
              .innerJoin(books, eq(books.id, progress.bookId))
              .where(and(eq(progress.memberId, which.memberId), isNull(books.ratingsRevealedAt)))
          ).map((r) => r.id);
    if (bookIds.length === 0) return;
    const pending = await db
      .select({ id: books.id })
      .from(books)
      .where(and(inArray(books.id, bookIds), isNull(books.ratingsRevealedAt)));
    for (const { id } of pending) {
      const revealed = await db.transaction((tx) => revealIfAllRated(tx, id, club.timeZone));
      if (revealed) await notifyRevealed(id, null);
    }
  });
}
