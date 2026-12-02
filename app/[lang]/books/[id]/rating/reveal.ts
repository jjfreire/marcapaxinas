import "server-only";

import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";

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
  const cause = await revealCause(tx, bookId, zone, now);
  if (!cause) return false;
  const done = await tx
    .update(books)
    .set({ ratingsRevealedAt: now, ratingsRevealCause: cause })
    .where(and(eq(books.id, bookId), isNull(books.ratingsRevealedAt)))
    .returning({ id: books.id });
  return done.length > 0;
}

// Whether a blind book is to be revealed now, and why. Reads only: the
// clock's checks run it outside a transaction first, so a page view only
// takes the write lock when there is something to write.
async function revealCause(conn: Db, bookId: string, zone: string, now: Date): Promise<"all" | "deadline" | null> {
  const [book] = await conn
    .select({ id: books.id, month: books.month, meetingAt: books.meetingAt })
    .from(books)
    .where(and(eq(books.id, bookId), isNull(books.ratingsRevealedAt)));
  if (!book) return null;
  const readers = (await clubReadersOf([book], zone, conn)).get(book.id) ?? [];
  if (readers.length < CLUB_MIN_READERS) return null;
  const rows = await conn
    .select({ memberId: ratings.memberId })
    .from(ratings)
    .where(and(eq(ratings.bookId, book.id), eq(ratings.later, false)));
  if (rows.length === 0) return null;
  const raters = await clubRaters(book, zone, conn);
  const rated = new Set(rows.map((r) => r.memberId));
  if (raters.every((id) => rated.has(id))) return "all";
  return ratingDeadline(book, zone).at <= now ? "deadline" : null;
}

// Blind again (decided 2026-12-02): the reveal is undone, the club
// raters' scores given as later readings while it was out count with the
// club again, and every score can change until it reveals again by the
// usual rules. Nobody is notified. Returns whether it hid the book now
// (only a revealed one, so of two racing callers only one does).
export async function hideRatings(tx: Db, bookId: string, zone: string): Promise<boolean> {
  const [book] = await tx
    .select({ id: books.id, month: books.month })
    .from(books)
    .where(and(eq(books.id, bookId), isNotNull(books.ratingsRevealedAt)));
  if (!book) return false;
  const raters = await clubRaters(book, zone, tx);
  const done = await tx
    .update(books)
    .set({ ratingsRevealedAt: null, ratingsRevealCause: null })
    .where(and(eq(books.id, book.id), isNotNull(books.ratingsRevealedAt)))
    .returning({ id: books.id });
  if (done.length === 0) return false;
  if (raters.length > 0) {
    await tx
      .update(ratings)
      .set({ later: false })
      .where(and(eq(ratings.bookId, book.id), inArray(ratings.memberId, raters)));
  }
  return true;
}

// A reveal by the deadline undoes itself when the deadline moves back to
// the future (the meetup edited or removed) and not every club rater has
// rated: blind again. Inside a write transaction; idempotent.
export async function hideIfDeadlineMoved(tx: Db, bookId: string, zone: string, now: Date): Promise<boolean> {
  if (!(await deadlineUndone(tx, bookId, zone, now))) return false;
  return hideRatings(tx, bookId, zone);
}

// Reads only, like revealCause.
async function deadlineUndone(conn: Db, bookId: string, zone: string, now: Date): Promise<boolean> {
  const [book] = await conn
    .select({ id: books.id, month: books.month, meetingAt: books.meetingAt })
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.ratingsRevealCause, "deadline")));
  if (!book || ratingDeadline(book, zone).at <= now) return false;
  // Everyone rated (later readings included, which would count with the
  // club again): it would reveal again at once, so it stays.
  const raters = await clubRaters(book, zone, conn);
  const rows = await conn.select({ memberId: ratings.memberId }).from(ratings).where(eq(ratings.bookId, book.id));
  const rated = new Set(rows.map((r) => r.memberId));
  return !raters.every((id) => rated.has(id));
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
      if (!(await revealCause(db, book.id, club.timeZone, now))) continue;
      const revealed = await db.transaction((tx) => revealIfReady(tx, book.id, club.timeZone, now));
      if (revealed) await notifyRevealed(book.id, null);
    }
    // And the other way: a deadline reveal whose deadline is ahead again.
    const byDeadline = await db
      .select({ id: books.id, month: books.month, meetingAt: books.meetingAt })
      .from(books)
      .where(and(eq(books.ratingsRevealCause, "deadline"), bookIds ? inArray(books.id, bookIds) : undefined));
    for (const book of byDeadline) {
      if (!(await deadlineUndone(db, book.id, club.timeZone, now))) continue;
      await db.transaction((tx) => hideIfDeadlineMoved(tx, book.id, club.timeZone, now));
    }
  });
}

// After a book's meetup changes (edited or removed): the deadline moved,
// so its ratings may be due, or blind again.
export async function recheckDeadline(bookId: string) {
  await revealDue(new Date(), [bookId]);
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
