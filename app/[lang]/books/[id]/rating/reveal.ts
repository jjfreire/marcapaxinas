import "server-only";

import { and, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import { books, progress, ratings } from "@/db/schema";
import { CLUB_MIN_READERS, clubRaters, clubReadersOf, ratingDeadline } from "@/lib/club-reading";
import { getClub } from "@/lib/data";
import { notify, quietly } from "@/lib/notify";

import type { Db } from "./state";

// The automatic reveal (decided 2026-11-27, with a deadline since
// 2026-12-02), with at least one club score: as soon as every club rater
// still reading has rated, or once the deadline (the meetup, or the end
// of the next month) has passed. Run inside the write transaction that
// may have completed it (a score, someone leaving the book or the club,
// the clock). Returns whether it revealed the book now: the update only
// takes an unrevealed book, so of two racing callers only one does.
export async function revealIfReady(tx: Db, bookId: string, zone: string, now: Date): Promise<boolean> {
  const [book] = await tx
    .select({ id: books.id, month: books.month, meetingAt: books.meetingAt })
    .from(books)
    .where(and(eq(books.id, bookId), isNull(books.ratingsRevealedAt)));
  if (!book) return false;
  const readers = (await clubReadersOf([book], zone, tx)).get(book.id) ?? [];
  if (readers.length < CLUB_MIN_READERS) return false;
  const rows = await tx
    .select({ memberId: ratings.memberId })
    .from(ratings)
    .where(and(eq(ratings.bookId, book.id), eq(ratings.later, false)));
  if (rows.length === 0) return false;
  if (ratingDeadline(book, zone).at > now) {
    const raters = await clubRaters(book, zone, tx);
    const rated = new Set(rows.map((r) => r.memberId));
    if (!raters.every((id) => rated.has(id))) return false;
  }
  const done = await tx
    .update(books)
    .set({ ratingsRevealedAt: now })
    .where(and(eq(books.id, book.id), isNull(books.ratingsRevealedAt)))
    .returning({ id: books.id });
  return done.length > 0;
}

// The deadline from the clock: books whose blind ratings are due (the
// deadline passed, a club score stored) are revealed and their readers
// told. Run from the daily job and lazily before the pages that show
// ratings (the book's Notes tab, Books, Home) render, so a reveal never
// waits for the morning. Cheap when nothing is due (one read); never
// throws. `bookIds`: only those books.
export async function revealDue(now: Date, bookIds?: string[]) {
  await quietly(async () => {
    if (bookIds?.length === 0) return;
    const club = await getClub();
    if (!club) return;
    const candidates = await db
      .selectDistinct({ id: books.id, month: books.month, meetingAt: books.meetingAt })
      .from(books)
      .innerJoin(ratings, and(eq(ratings.bookId, books.id), eq(ratings.later, false)))
      .where(and(isNull(books.ratingsRevealedAt), bookIds ? inArray(books.id, bookIds) : undefined));
    for (const book of candidates) {
      if (ratingDeadline(book, club.timeZone).at > now) continue;
      const revealed = await db.transaction((tx) => revealIfReady(tx, book.id, club.timeZone, now));
      if (revealed) await notifyRevealed(book.id, null);
    }
  });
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
      const revealed = await db.transaction((tx) => revealIfReady(tx, id, club.timeZone, new Date()));
      if (revealed) await notifyRevealed(id, null);
    }
  });
}
