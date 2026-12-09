import "server-only";

import { and, eq, gt, inArray, isNull, ne, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import { db } from "@/db";
import { books, characters, characterTakes, notes, quotes, reflections, tabVisits } from "@/db/schema";
import { visibleAt } from "@/lib/spoilers";

// M5 "new" marks (PLAN.md, 2026-11-27): what others wrote in a book's tab
// since the member last opened it. Counts follow the spoiler rule like
// every listing: only what is at or before the viewer's progress, never
// a deleted note. The viewer's own writing is never news.

export type NewsTab = "notes" | "characters" | "quotes";
export const newsTabs: NewsTab[] = ["notes", "characters", "quotes"];

// A visit more than this after the last one starts a new sitting.
const SITTING_MS = 30 * 60_000;

type Visit = { tab: NewsTab; seenAt: Date; prevSeenAt: Date | null };

export async function getVisits(memberId: string, bookId: string): Promise<Visit[]> {
  return db
    .select({ tab: tabVisits.tab, seenAt: tabVisits.seenAt, prevSeenAt: tabVisits.prevSeenAt })
    .from(tabVisits)
    .where(and(eq(tabVisits.memberId, memberId), eq(tabVisits.bookId, bookId)));
}

// What the tab being shown marks as new: since the visit before this
// sitting. Null: never opened, so everything is new.
export function sinceForPage(visit: Visit | undefined, now: Date): Date | null {
  if (!visit) return null;
  return now.getTime() - visit.seenAt.getTime() > SITTING_MS ? visit.seenAt : visit.prevSeenAt;
}

// Called when a tab is shown (from the client, after it rendered).
export async function recordVisit(memberId: string, bookId: string, tab: NewsTab, now: Date) {
  const [visit] = await db
    .select()
    .from(tabVisits)
    .where(and(eq(tabVisits.memberId, memberId), eq(tabVisits.bookId, bookId), eq(tabVisits.tab, tab)));
  // Never backwards: Next shows a page it kept hidden again with its old
  // render time.
  if (visit && now <= visit.seenAt) return;
  const newSitting = !visit || now.getTime() - visit.seenAt.getTime() > SITTING_MS;
  await db
    .insert(tabVisits)
    .values({ memberId, bookId, tab, seenAt: now, prevSeenAt: null })
    .onConflictDoUpdate({
      target: [tabVisits.memberId, tabVisits.bookId, tabVisits.tab],
      set: newSitting ? { seenAt: now, prevSeenAt: visit?.seenAt ?? null } : { seenAt: now },
    });
}

const after = (column: Parameters<typeof gt>[0], since: Date | null): SQL | undefined =>
  since ? gt(column, since) : undefined;

const parents = alias(notes, "news_parents");

// Notes and replies others wrote after `since`, visible to the viewer:
// the positions (of the thread) they are under, with how many.
export async function newNotesByPosition(bookId: string, me: string, progress: number, since: Date | null) {
  const rows = await db
    .select({ position: notes.position, parentPosition: parents.position })
    .from(notes)
    .leftJoin(parents, eq(notes.parentId, parents.id))
    .where(
      and(
        eq(notes.bookId, bookId),
        ne(notes.memberId, me),
        isNull(notes.deletedAt),
        visibleAt(notes.position, progress),
        after(notes.createdAt, since),
      ),
    );
  const counts = new Map<number, number>();
  for (const r of rows) {
    const at = r.parentPosition ?? r.position;
    counts.set(at, (counts.get(at) ?? 0) + 1);
  }
  return counts;
}

// Characters others added after `since`, and visible takes by others
// after it, by character (only characters the viewer can see).
export async function newByCharacter(bookId: string, me: string, progress: number, since: Date | null) {
  const [added, takes] = await Promise.all([
    db
      .select({ id: characters.id })
      .from(characters)
      .where(
        and(
          eq(characters.bookId, bookId),
          visibleAt(characters.position, progress),
          or(isNull(characters.createdBy), ne(characters.createdBy, me)),
          after(characters.createdAt, since),
        ),
      ),
    db
      .select({ id: characterTakes.characterId })
      .from(characterTakes)
      .innerJoin(characters, eq(characters.id, characterTakes.characterId))
      .where(
        and(
          eq(characters.bookId, bookId),
          visibleAt(characters.position, progress),
          visibleAt(characterTakes.position, progress),
          ne(characterTakes.memberId, me),
          after(characterTakes.createdAt, since),
        ),
      ),
  ]);
  const counts = new Map<string, number>();
  for (const r of [...added, ...takes]) counts.set(r.id, (counts.get(r.id) ?? 0) + 1);
  return counts;
}

// Final reflections others left after `since`: only for a viewer at the
// book's end (they're about the whole book).
export async function countNewReflections(bookId: string, me: string, progress: number, since: Date | null) {
  const rows = await db
    .select({ id: reflections.id })
    .from(reflections)
    .innerJoin(books, eq(books.id, reflections.bookId))
    .where(
      and(
        eq(reflections.bookId, bookId),
        ne(reflections.memberId, me),
        visibleAt(books.length, progress),
        after(reflections.createdAt, since),
      ),
    );
  return rows.length;
}

export async function countNewQuotes(bookId: string, me: string, progress: number, since: Date | null) {
  return db.$count(
    quotes,
    and(eq(quotes.bookId, bookId), ne(quotes.memberId, me), visibleAt(quotes.position, progress), after(quotes.createdAt, since)),
  );
}

// How much is new in each tab since the member last opened it (its latest
// visit, so what they just looked at no longer counts): the dots on the
// book's tabs and the count on its home card.
export async function countNews(bookId: string, me: string, progress: number, visits: Visit[]) {
  const since = (tab: NewsTab) => visits.find((v) => v.tab === tab)?.seenAt ?? null;
  const [byPosition, byCharacter, quoteCount, reflectionCount] = await Promise.all([
    newNotesByPosition(bookId, me, progress, since("notes")),
    newByCharacter(bookId, me, progress, since("characters")),
    countNewQuotes(bookId, me, progress, since("quotes")),
    // Final reflections sit on the notes tab.
    countNewReflections(bookId, me, progress, since("notes")),
  ]);
  const sum = (m: Map<unknown, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  return { notes: sum(byPosition) + reflectionCount, characters: sum(byCharacter), quotes: quoteCount };
}

// The same for the home cards: one total per book, for the books the
// member reads (progress by book).
export async function countNewsForBooks(me: string, books: { id: string; progress: number }[]) {
  if (books.length === 0) return new Map<string, number>();
  const visits = await db
    .select({ bookId: tabVisits.bookId, tab: tabVisits.tab, seenAt: tabVisits.seenAt, prevSeenAt: tabVisits.prevSeenAt })
    .from(tabVisits)
    .where(and(eq(tabVisits.memberId, me), inArray(tabVisits.bookId, books.map((b) => b.id))));
  const totals = await Promise.all(
    books.map(async (b) => {
      const n = await countNews(b.id, me, b.progress, visits.filter((v) => v.bookId === b.id));
      return [b.id, n.notes + n.characters + n.quotes] as const;
    }),
  );
  return new Map(totals);
}
