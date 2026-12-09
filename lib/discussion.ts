import "server-only";

import { and, asc, count, desc, eq, exists, gt, inArray, isNull, lt, lte, max, min, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import { db } from "@/db";
import { books, characters, characterTakes, members, notes, progress, quotes, spoilerPeeks } from "@/db/schema";

import type { Book } from "./data";
import { aheadOf, visibleAt } from "@/lib/spoilers";

// The spoiler rule lives here: every read below takes the viewer's
// progress and filters `position <= progress` in SQL. Nothing hidden is
// fetched, so nothing hidden can leak into a page.

export type Author = { id: string; name: string; avatar: string | null };

const author = { id: members.id, name: members.name, avatar: members.avatar };

// What two character names must not share in one book.
export const nameKey = (name: string) => name.trim().toLocaleLowerCase();

export async function getBook(bookId: string): Promise<Book | null> {
  const [book] = await db.select().from(books).where(eq(books.id, bookId));
  return book ?? null;
}

// The viewer's position on a book; 0 if they haven't marked any.
export async function getProgress(memberId: string, bookId: string): Promise<number> {
  const [row] = await db
    .select({ position: progress.position })
    .from(progress)
    .where(and(eq(progress.memberId, memberId), eq(progress.bookId, bookId)));
  return row?.position ?? 0;
}

// Where the viewer is on a book and whether they read it (joined and not
// left). Leaving keeps the position, so what they could see stays visible.
export async function getReading(memberId: string, bookId: string) {
  const [[row], peeks] = await Promise.all([
    db
      .select({ position: progress.position, leftAt: progress.leftAt })
      .from(progress)
      .where(and(eq(progress.memberId, memberId), eq(progress.bookId, bookId))),
    db.$count(spoilerPeeks, and(eq(spoilerPeeks.memberId, memberId), eq(spoilerPeeks.bookId, bookId))),
  ]);
  const isReader = !!row && row.leftAt === null;
  return {
    position: row?.position ?? 0,
    isReader,
    // Chose to see the whole book with spoilers. Only counts for someone
    // who doesn't read it: joining removes the choice anyway.
    peeking: !isReader && peeks > 0,
  };
}

export function editableUntil(createdAt: Date, editWindowMinutes: number) {
  return new Date(createdAt.getTime() + editWindowMinutes * 60_000);
}

// Minutes left to edit, or 0 if the window is over.
// Still inside the club's edit window at `now`: the one comparison, for
// notes, takes, quotes and vote suggestions, on the page and in actions.
export function withinEditWindow(createdAt: Date, editWindowMinutes: number, now: Date) {
  return now.getTime() < editableUntil(createdAt, editWindowMinutes).getTime();
}

export function minutesLeftToEdit(createdAt: Date, editWindowMinutes: number, now: Date) {
  const left = editableUntil(createdAt, editWindowMinutes).getTime() - now.getTime();
  return left > 0 ? Math.ceil(left / 60_000) : 0;
}

// --- Notes and replies ------------------------------------------------------

export type NoteView = {
  id: string;
  author: Author;
  position: number;
  page: number | null;
  body: string | null; // null: deleted
  createdAt: Date;
  editedAt: Date | null;
};

export type Thread = NoteView & { replies: NoteView[]; hiddenReplies: number };

const noteFields = {
  id: notes.id,
  position: notes.position,
  page: notes.page,
  body: notes.body,
  createdAt: notes.createdAt,
  editedAt: notes.editedAt,
  author,
};

// A top-level note is shown while it's live, or deleted but still holding
// live replies the viewer can see (as a placeholder, without its text).
const replies = alias(notes, "replies");
const shownThread = (viewerProgress: number) =>
  or(
    isNull(notes.deletedAt),
    exists(
      db
        .select({ one: sql`1` })
        .from(replies)
        .where(
          and(eq(replies.parentId, notes.id), isNull(replies.deletedAt), visibleAt(replies.position, viewerProgress)),
        ),
    ),
  );

// Visible threads at one position, in the viewer's book.
const threadsAt = (bookId: string, position: number, viewerProgress: number) =>
  and(
    eq(notes.bookId, bookId),
    isNull(notes.parentId),
    eq(notes.position, position),
    visibleAt(notes.position, viewerProgress),
    shownThread(viewerProgress),
  );

export type NotePosition = { position: number; notes: number; replies: number };

// The notes index: every position with visible threads, from the viewer's
// progress backwards, with how many visible notes and live visible replies
// each has. Replies count under their note's position.
export async function listNotePositions(bookId: string, viewerProgress: number): Promise<NotePosition[]> {
  const parents = alias(notes, "parents");
  const [threads, replyCounts] = await Promise.all([
    db
      .select({ position: notes.position, n: count() })
      .from(notes)
      .where(
        and(eq(notes.bookId, bookId), isNull(notes.parentId), visibleAt(notes.position, viewerProgress), shownThread(viewerProgress)),
      )
      .groupBy(notes.position)
      .orderBy(desc(notes.position)),
    db
      .select({ position: parents.position, n: count() })
      .from(notes)
      .innerJoin(parents, eq(notes.parentId, parents.id))
      .where(
        and(
          eq(parents.bookId, bookId),
          visibleAt(parents.position, viewerProgress),
          visibleAt(notes.position, viewerProgress),
          isNull(notes.deletedAt),
        ),
      )
      .groupBy(parents.position),
  ]);
  const repliesBy = new Map(replyCounts.map((r) => [r.position, r.n]));
  return threads.map((t) => ({ position: t.position, notes: t.n, replies: repliesBy.get(t.position) ?? 0 }));
}

// One position's threads in conversation order (oldest first), the first
// `limit` of them, each with its visible replies (oldest first) and how
// many live ones are ahead. Past the viewer's progress it returns nothing,
// whatever is anchored there.
export async function listThreadsAt(
  bookId: string,
  position: number,
  viewerProgress: number,
  limit: number,
): Promise<{ threads: Thread[]; total: number }> {
  if (position > viewerProgress) return { threads: [], total: 0 };
  const where = threadsAt(bookId, position, viewerProgress);
  const [top, total] = await Promise.all([
    db
      .select(noteFields)
      .from(notes)
      .innerJoin(members, eq(notes.memberId, members.id))
      .where(where)
      .orderBy(asc(notes.createdAt), asc(notes.id))
      .limit(limit),
    db.$count(notes, where),
  ]);
  if (top.length === 0) return { threads: [], total };
  const ids = top.map((n) => n.id);

  const [shown, hidden] = await Promise.all([
    // Deleted replies have nothing under them, so they just disappear.
    db
      .select({ ...noteFields, parentId: notes.parentId })
      .from(notes)
      .innerJoin(members, eq(notes.memberId, members.id))
      .where(and(inArray(notes.parentId, ids), visibleAt(notes.position, viewerProgress), isNull(notes.deletedAt)))
      .orderBy(asc(notes.createdAt), asc(notes.id)),
    db
      .select({ parentId: notes.parentId, n: count() })
      .from(notes)
      .where(and(inArray(notes.parentId, ids), aheadOf(notes.position, viewerProgress), isNull(notes.deletedAt)))
      .groupBy(notes.parentId),
  ]);
  const hiddenBy = new Map(hidden.map((h) => [h.parentId, h.n]));
  const threads = top.map((note) => ({
    ...note,
    replies: shown
      .filter((r) => r.parentId === note.id)
      .map((r) => ({
        id: r.id,
        author: r.author,
        position: r.position,
        page: r.page,
        body: r.body,
        createdAt: r.createdAt,
        editedAt: r.editedAt,
      })),
    hiddenReplies: hiddenBy.get(note.id) ?? 0,
  }));
  return { threads, total };
}

// The closest positions before and after `position` that have visible
// threads; only positions up to the viewer's progress are considered.
export async function neighbourPositions(bookId: string, position: number, viewerProgress: number) {
  const visible = and(
    eq(notes.bookId, bookId),
    isNull(notes.parentId),
    visibleAt(notes.position, viewerProgress),
    shownThread(viewerProgress),
  );
  const [[before], [after]] = await Promise.all([
    db
      .select({ position: max(notes.position) })
      .from(notes)
      .where(and(visible, lt(notes.position, position))),
    db
      .select({ position: min(notes.position) })
      .from(notes)
      .where(and(visible, gt(notes.position, position))),
  ]);
  return { previous: before?.position ?? null, next: after?.position ?? null };
}

// Where a thread falls in its position's feed (1 for the oldest), so a
// link to it (`?note=`, after posting or from a reply notification) can
// load enough pages to show it. Null unless it's a thread the viewer sees
// at this very position: then the page is the same as without the link.
export async function threadRank(
  bookId: string,
  position: number,
  viewerProgress: number,
  noteId: string,
): Promise<number | null> {
  if (position > viewerProgress) return null;
  const where = threadsAt(bookId, position, viewerProgress);
  const [target] = await db
    .select({ id: notes.id, createdAt: notes.createdAt })
    .from(notes)
    .where(and(where, eq(notes.id, noteId)));
  if (!target) return null;
  // Same order as listThreadsAt: oldest first, then by id.
  return db.$count(
    notes,
    and(
      where,
      or(
        lt(notes.createdAt, target.createdAt),
        and(eq(notes.createdAt, target.createdAt), lte(notes.id, target.id)),
      ),
    ),
  );
}

// --- Characters and takes -----------------------------------------------------

export type CharacterView = {
  id: string;
  name: string;
  position: number;
  takes: number; // visible to the viewer
};

export async function listCharacters(bookId: string, viewerProgress: number): Promise<CharacterView[]> {
  const rows = await db
    .select({ id: characters.id, name: characters.name, position: characters.position })
    .from(characters)
    .where(and(eq(characters.bookId, bookId), visibleAt(characters.position, viewerProgress)))
    .orderBy(asc(characters.name), asc(characters.id));
  if (rows.length === 0) return [];
  const counts = await db
    .select({ characterId: characterTakes.characterId, n: count() })
    .from(characterTakes)
    .where(
      and(
        inArray(
          characterTakes.characterId,
          rows.map((r) => r.id),
        ),
        visibleAt(characterTakes.position, viewerProgress),
      ),
    )
    .groupBy(characterTakes.characterId);
  const by = new Map(counts.map((c) => [c.characterId, c.n]));
  return rows.map((r) => ({ ...r, takes: by.get(r.id) ?? 0 }));
}

// The characters before and after this one in the list's order (by name),
// among those the viewer has reached: a hidden one in between is skipped
// as if it weren't there.
export async function characterNeighbours(bookId: string, characterId: string, viewerProgress: number) {
  const rows = await db
    .select({ id: characters.id, name: characters.name })
    .from(characters)
    .where(and(eq(characters.bookId, bookId), visibleAt(characters.position, viewerProgress)))
    .orderBy(asc(characters.name), asc(characters.id));
  const i = rows.findIndex((r) => r.id === characterId);
  if (i < 0) return { previous: null, next: null };
  return { previous: rows[i - 1] ?? null, next: rows[i + 1] ?? null };
}

// One character, only if the viewer has reached where it appears.
export async function getCharacter(bookId: string, characterId: string, viewerProgress: number) {
  const [row] = await db
    .select({ id: characters.id, name: characters.name, position: characters.position })
    .from(characters)
    .where(
      and(
        eq(characters.id, characterId),
        eq(characters.bookId, bookId),
        visibleAt(characters.position, viewerProgress),
      ),
    );
  return row ?? null;
}

export type TakeView = {
  id: string;
  author: Author;
  position: number;
  body: string;
  createdAt: Date;
  editedAt: Date | null;
};

export async function listTakes(characterId: string, viewerProgress: number): Promise<TakeView[]> {
  return db
    .select({
      id: characterTakes.id,
      position: characterTakes.position,
      body: characterTakes.body,
      createdAt: characterTakes.createdAt,
      editedAt: characterTakes.editedAt,
      author,
    })
    .from(characterTakes)
    .innerJoin(members, eq(characterTakes.memberId, members.id))
    .where(and(eq(characterTakes.characterId, characterId), visibleAt(characterTakes.position, viewerProgress)))
    .orderBy(asc(characterTakes.position), asc(characterTakes.createdAt));
}

export async function countHiddenTakes(characterId: string, viewerProgress: number) {
  return db.$count(
    characterTakes,
    and(eq(characterTakes.characterId, characterId), aheadOf(characterTakes.position, viewerProgress)),
  );
}

// --- Quotes -------------------------------------------------------------------

export type QuoteView = {
  id: string;
  author: Author;
  position: number;
  page: number | null;
  text: string;
  createdAt: Date;
  editedAt: Date | null;
};

export async function listQuotes(bookId: string, viewerProgress: number): Promise<QuoteView[]> {
  return db
    .select({
      id: quotes.id,
      position: quotes.position,
      page: quotes.page,
      text: quotes.text,
      createdAt: quotes.createdAt,
      editedAt: quotes.editedAt,
      author,
    })
    .from(quotes)
    .innerJoin(members, eq(quotes.memberId, members.id))
    .where(and(eq(quotes.bookId, bookId), visibleAt(quotes.position, viewerProgress)))
    .orderBy(asc(quotes.position), asc(quotes.createdAt));
}

// --- What's ahead ---------------------------------------------------------------

// Only numbers: how much is anchored past the viewer's progress (live
// top-level notes, characters, quotes). Replies ahead under a visible note
// are counted in their thread; under a hidden note they come with it.
export async function countAhead(bookId: string, viewerProgress: number) {
  const [notesAhead, charactersAhead, quotesAhead] = await Promise.all([
    db.$count(
      notes,
      and(
        eq(notes.bookId, bookId),
        isNull(notes.parentId),
        aheadOf(notes.position, viewerProgress),
        isNull(notes.deletedAt),
      ),
    ),
    db.$count(characters, and(eq(characters.bookId, bookId), aheadOf(characters.position, viewerProgress))),
    db.$count(quotes, and(eq(quotes.bookId, bookId), aheadOf(quotes.position, viewerProgress))),
  ]);
  return { notes: notesAhead, characters: charactersAhead, quotes: quotesAhead };
}
