import "server-only";

import { and, eq, gt, isNull, lte, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import { db } from "@/db";
import { characters, characterTakes, notes, quotes, reflections } from "@/db/schema";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { AnchorUnit } from "@/lib/format";
import { plural } from "@/lib/format";

// The unlock notice (PLAN.md, "Unlocking while reading", 2026-11-27): what
// moving a reader's progress from `from` to `to` made visible to them,
// written by others. Counts and positions only, never content: each query
// keeps `from < position <= to`, the spoiler rule's own boundary.

export type UnlockKind = "notes" | "replies" | "characters" | "takes" | "quotes" | "reflections";
export type UnlockTab = "notes" | "characters" | "quotes";

export type Unlocked = {
  counts: Record<UnlockKind, number>;
  // Where they were unlocked: the positions the viewer finds them under
  // (a reply under its thread's note, a take where it shows).
  min: number;
  max: number;
};

const parents = alias(notes, "unlock_parents");
const inRange = (column: Parameters<typeof gt>[0], from: number, to: number) =>
  and(gt(column, from), lte(column, to));

export async function countUnlocked(
  book: { id: string; length: number },
  me: string,
  from: number,
  to: number,
): Promise<Unlocked | null> {
  if (to <= from) return null;
  const [noteRows, characterRows, takeRows, quoteRows, reflectionCount] = await Promise.all([
    // Notes and replies: a reply shows once its own position is reached,
    // listed under its note's position.
    db
      .select({ isReply: sql<number>`${notes.parentId} is not null`, at: sql<number>`coalesce(${parents.position}, ${notes.position})` })
      .from(notes)
      .leftJoin(parents, eq(notes.parentId, parents.id))
      .where(and(eq(notes.bookId, book.id), ne(notes.memberId, me), isNull(notes.deletedAt), inRange(notes.position, from, to))),
    db
      .select({ at: characters.position })
      .from(characters)
      .where(
        and(
          eq(characters.bookId, book.id),
          or(isNull(characters.createdBy), ne(characters.createdBy, me)),
          inRange(characters.position, from, to),
        ),
      ),
    // A take shows when both it and its character are within progress:
    // it unlocks at the later of the two.
    db
      .select({ at: sql<number>`max(${characterTakes.position}, ${characters.position})` })
      .from(characterTakes)
      .innerJoin(characters, eq(characters.id, characterTakes.characterId))
      .where(
        and(
          eq(characters.bookId, book.id),
          ne(characterTakes.memberId, me),
          lte(characterTakes.position, to),
          lte(characters.position, to),
          or(gt(characterTakes.position, from), gt(characters.position, from)),
        ),
      ),
    db
      .select({ at: quotes.position })
      .from(quotes)
      .where(and(eq(quotes.bookId, book.id), ne(quotes.memberId, me), inRange(quotes.position, from, to))),
    // Final reflections are read at the book's end: only reaching it now
    // unlocks them.
    from < book.length && to >= book.length
      ? db.$count(reflections, and(eq(reflections.bookId, book.id), ne(reflections.memberId, me)))
      : Promise.resolve(0),
  ]);

  const positions = [
    ...noteRows.map((r) => Number(r.at)),
    ...characterRows.map((r) => r.at),
    ...takeRows.map((r) => Number(r.at)),
    ...quoteRows.map((r) => r.at),
    ...(reflectionCount > 0 ? [book.length] : []),
  ];
  if (positions.length === 0) return null;
  return {
    counts: {
      notes: noteRows.filter((r) => !r.isReply).length,
      replies: noteRows.filter((r) => r.isReply).length,
      characters: characterRows.length,
      takes: takeRows.length,
      quotes: quoteRows.length,
      reflections: reflectionCount,
    },
    min: Math.min(...positions),
    max: Math.max(...positions),
  };
}

// The tab that holds the most of it (notes first on a tie): where the
// notice's link goes.
export function unlockTab({ counts }: Unlocked): UnlockTab {
  const by: Record<UnlockTab, number> = {
    notes: counts.notes + counts.replies + counts.reflections,
    characters: counts.characters + counts.takes,
    quotes: counts.quotes,
  };
  return (["notes", "characters", "quotes"] as const).reduce((best, tab) => (by[tab] > by[best] ? tab : best));
}

export type UnlockNotice = { text: string; href: string; link: string; close: string };

// "Has desbloqueado 4 notas y 1 cita en los caps. 3–5", with a link to the
// tab that holds the most. Written on the server, in the member's language.
export function unlockNotice(
  dict: Dictionary,
  locale: Locale,
  book: { id: string; anchorUnit: AnchorUnit },
  unlocked: Unlocked,
): UnlockNotice {
  const u = dict.unlock;
  const kinds: UnlockKind[] = ["notes", "replies", "characters", "takes", "quotes", "reflections"];
  const items = kinds
    .filter((k) => unlocked.counts[k] > 0)
    .map((k) => plural(u.items[k], unlocked.counts[k]));
  const where = u.where[book.anchorUnit];
  const tab = unlockTab(unlocked);
  const base = `/${locale}/books/${book.id}`;
  return {
    text: fmt(u.sentence, {
      items: new Intl.ListFormat(locale, { type: "conjunction" }).format(items),
      where:
        unlocked.min === unlocked.max
          ? fmt(where.one, { n: unlocked.min })
          : fmt(where.range, { from: unlocked.min, to: unlocked.max }),
    }),
    href: tab === "notes" ? base : `${base}/${tab}`,
    link: u.link[tab],
    close: u.close,
  };
}
