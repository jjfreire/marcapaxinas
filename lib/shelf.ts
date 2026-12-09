import "server-only";

import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import { books, members, progress, quotes, spoilerPeeks } from "@/db/schema";
import { countBookContent } from "@/lib/books";
import { clubReadings } from "@/lib/club-reading";
import { ratingSummaries, type RatingSummary } from "@/lib/ratings";
import { instantToWall } from "@/lib/zoned";
import { effectiveProgress, visibleAt } from "@/lib/spoilers";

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
      pickedBy: books.pickedBy,
      cloth: books.cloth,
      createdAt: books.createdAt,
      readers: count(members.id),
    })
    .from(books)
    .leftJoin(progress, and(eq(progress.bookId, books.id), isNull(progress.leftAt)))
    .leftJoin(members, and(eq(members.id, progress.memberId), isNull(members.removedAt)))
    .groupBy(books.id)
    .orderBy(desc(books.month), asc(books.createdAt));
}

export type ShelfRow = Awaited<ReturnType<typeof listBooksWithReaders>>[number];

// Where `memberId` is on each book they read (joined, not left).
export async function getMyPositions(memberId: string) {
  const rows = await db
    .select({ bookId: progress.bookId, position: progress.position })
    .from(progress)
    .where(and(eq(progress.memberId, memberId), isNull(progress.leftAt)));
  return new Map(rows.map((r) => [r.bookId, r.position]));
}

// --- The two shelves (M6, decided 2026-11-27) --------------------------------

// The viewer's relation to a book: their progress row (also after
// leaving: leaving keeps what they could see) and whether they chose to
// see it all.
export type Mine = {
  position: number;
  isReader: boolean;
  finished: boolean;
  finishedAt: Date | null;
  peeking: boolean;
};

export async function getMine(memberId: string): Promise<Map<string, Mine>> {
  const [rows, peeks] = await Promise.all([
    db
      .select({
        bookId: progress.bookId,
        position: progress.position,
        leftAt: progress.leftAt,
        finishedAt: progress.finishedAt,
        updatedAt: progress.updatedAt,
        length: books.length,
      })
      .from(progress)
      .innerJoin(books, eq(books.id, progress.bookId))
      .where(eq(progress.memberId, memberId)),
    db.select({ bookId: spoilerPeeks.bookId }).from(spoilerPeeks).where(eq(spoilerPeeks.memberId, memberId)),
  ]);
  const peeking = new Set(peeks.map((p) => p.bookId));
  const out = new Map<string, Mine>();
  for (const r of rows) {
    const isReader = r.leftAt === null;
    const finished = r.position >= r.length;
    out.set(r.bookId, {
      position: r.position,
      isReader,
      finished,
      // Old rows may lack it: the last progress change is when it happened.
      finishedAt: finished ? (r.finishedAt ?? r.updatedAt) : null,
      peeking: !isReader && peeking.has(r.bookId),
    });
  }
  for (const id of peeking) {
    if (!out.has(id)) out.set(id, { position: 0, isReader: false, finished: false, finishedAt: null, peeking: true });
  }
  return out;
}

// Read, for the shelves: a book I read through (finished, even if I left
// it afterwards) or am reading now. The rest (never joined, or left
// before the end) is "not read": its spine is quieter and invites me in.
export function hasRead(mine: Mine | undefined) {
  return !!mine && (mine.isReader || mine.finished);
}

// One shelf per year, newest first, each with its books newest first.
export type YearShelf = { year: string; books: ShelfRow[] };

function byYear(list: ShelfRow[], yearOf: (b: ShelfRow) => string): YearShelf[] {
  const years = new Map<string, ShelfRow[]>();
  for (const b of list) {
    const y = yearOf(b);
    years.set(y, [...(years.get(y) ?? []), b]);
  }
  return [...years].sort(([a], [b]) => b.localeCompare(a)).map(([year, books]) => ({ year, books }));
}

// The club's shelf: the books of earlier months that the club read (at
// least two readers in their month, lib/club-reading.ts), by the book's
// month. A past book with one reader isn't on it.
export async function clubShelf(rows: ShelfRow[], month: string, zone: string): Promise<YearShelf[]> {
  const past = rows.filter((b) => b.month < month);
  const club = await clubReadings(past, zone);
  return byYear(
    past.filter((b) => club.get(b.id)),
    (b) => b.month.slice(0, 4),
  );
}

// My shelf: the books I finished (and didn't leave), by when I finished
// them in the club's time zone, so January's book finished in June sits
// on my June. It holds books the club didn't read too.
export function myShelf(rows: ShelfRow[], mine: Map<string, Mine>, zone: string): YearShelf[] {
  const done = rows
    .filter((b) => {
      const m = mine.get(b.id);
      return m?.isReader && m.finished;
    })
    .map((b) => ({ b, at: mine.get(b.id)!.finishedAt!.getTime() }))
    .sort((x, y) => y.at - x.at)
    .map(({ b }) => b);
  return byYear(done, (b) => instantToWall(mine.get(b.id)!.finishedAt!, zone).slice(0, 4));
}

// What a pulled-out spine's card shows. Quotes follow the spoiler rule in
// the query: only those at or before where the viewer sees (the whole
// book if they finished it or chose to see it all). Waiting counts are
// numbers only, for books the viewer hasn't read.
export type ShelfCard = {
  pickerName: string | null;
  rating: RatingSummary | null;
  quotes: { id: string; text: string; author: string }[];
  visibleQuotes: number;
  totalQuotes: number;
  waiting: Awaited<ReturnType<typeof countBookContent>> | null;
};

export const CARD_QUOTES = 3;

export async function shelfCards(list: ShelfRow[], mine: Map<string, Mine>): Promise<Map<string, ShelfCard>> {
  const out = new Map<string, ShelfCard>();
  if (list.length === 0) return out;
  const ids = list.map((b) => b.id);
  const [summaries, people, totals] = await Promise.all([
    ratingSummaries(ids),
    db.select({ id: members.id, name: members.name }).from(members),
    db
      .select({ bookId: quotes.bookId, n: count() })
      .from(quotes)
      .where(inArray(quotes.bookId, ids))
      .groupBy(quotes.bookId),
  ]);
  await Promise.all(
    list.map(async (book) => {
      const m = mine.get(book.id);
      const sees = m ? effectiveProgress(book, m) : 0;
      const visible = and(eq(quotes.bookId, book.id), visibleAt(quotes.position, sees));
      const [shown, visibleQuotes, waiting] = await Promise.all([
        sees > 0
          ? db
              .select({ id: quotes.id, text: quotes.text, author: members.name })
              .from(quotes)
              .innerJoin(members, eq(members.id, quotes.memberId))
              .where(visible)
              .orderBy(asc(quotes.position), asc(quotes.createdAt))
              .limit(CARD_QUOTES)
          : [],
        sees > 0 ? db.$count(quotes, visible) : 0,
        hasRead(m) ? null : countBookContent(book.id),
      ]);
      out.set(book.id, {
        pickerName: people.find((p) => p.id === book.pickedBy)?.name ?? null,
        rating: summaries.get(book.id) ?? null,
        quotes: shown,
        visibleQuotes,
        totalQuotes: totals.find((t) => t.bookId === book.id)?.n ?? 0,
        waiting,
      });
    }),
  );
  return out;
}

// The Club screen: every member still in the club (by name), when the
// club began (its first member's arrival, removed ones included), and the
// books of `month` with their readers (joined, not left, still in the
// club). Positions are progress, not content: no spoiler rule applies.
export async function getClubBoard(month: string, locale: string) {
  // SQLite sorts by bytes ("Zoe" before "Óscar"): sort by the reader's
  // language instead.
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const byName = (a: { name: string }, b: { name: string }) => collator.compare(a.name, b.name);
  const [people, [first], monthBooks] = await Promise.all([
    db.select().from(members).where(isNull(members.removedAt)).orderBy(asc(members.name)),
    db.select({ at: members.createdAt }).from(members).orderBy(asc(members.createdAt)).limit(1),
    db
      .select({ id: books.id, title: books.title, author: books.author, anchorUnit: books.anchorUnit, length: books.length })
      .from(books)
      .where(eq(books.month, month))
      .orderBy(asc(books.createdAt)),
  ]);
  const rows = monthBooks.length
    ? await db
        .select({
          bookId: progress.bookId,
          id: members.id,
          name: members.name,
          avatar: members.avatar,
          position: progress.position,
        })
        .from(progress)
        .innerJoin(members, and(eq(members.id, progress.memberId), isNull(members.removedAt)))
        .where(
          and(
            inArray(
              progress.bookId,
              monthBooks.map((b) => b.id),
            ),
            isNull(progress.leftAt),
          ),
        )
        .orderBy(asc(members.name))
    : [];
  return {
    people: people.sort(byName),
    since: first?.at ?? null,
    books: monthBooks.map((book) => ({
      ...book,
      readers: rows
        .filter((r) => r.bookId === book.id)
        .sort(byName)
        .map(({ id, name, avatar, position }) => ({ id, name, avatar, position })),
    })),
  };
}
