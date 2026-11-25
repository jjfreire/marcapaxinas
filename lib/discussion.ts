import "server-only";

import { and, asc, count, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { books, characters, characterTakes, members, notes, progress, quotes } from "@/db/schema";

import type { Book } from "./data";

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
  const [row] = await db
    .select({ position: progress.position, leftAt: progress.leftAt })
    .from(progress)
    .where(and(eq(progress.memberId, memberId), eq(progress.bookId, bookId)));
  return { position: row?.position ?? 0, isReader: !!row && row.leftAt === null };
}

// "Now", for edit windows in a render. Reading the clock makes the render
// request-time (Cache Components), hence connection() first.
export async function renderNow(): Promise<Date> {
  await connection();
  return new Date();
}

export function editableUntil(createdAt: Date, editWindowMinutes: number) {
  return new Date(createdAt.getTime() + editWindowMinutes * 60_000);
}

// Minutes left to edit, or 0 if the window is over.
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

// Top-level notes the viewer can see, oldest position first, each with its
// visible replies and how many more are ahead. A deleted note stays as a
// placeholder only while it still has replies.
export async function listThreads(bookId: string, viewerProgress: number): Promise<Thread[]> {
  const top = await db
    .select(noteFields)
    .from(notes)
    .innerJoin(members, eq(notes.memberId, members.id))
    .where(and(eq(notes.bookId, bookId), isNull(notes.parentId), lte(notes.position, viewerProgress)))
    .orderBy(asc(notes.position), asc(notes.createdAt));
  if (top.length === 0) return [];
  const ids = top.map((n) => n.id);

  const replies = await db
    .select({ ...noteFields, parentId: notes.parentId })
    .from(notes)
    .innerJoin(members, eq(notes.memberId, members.id))
    .where(and(inArray(notes.parentId, ids), lte(notes.position, viewerProgress)))
    .orderBy(asc(notes.position), asc(notes.createdAt));

  const hidden = await db
    .select({ parentId: notes.parentId, n: count() })
    .from(notes)
    .where(and(inArray(notes.parentId, ids), gt(notes.position, viewerProgress), isNull(notes.deletedAt)))
    .groupBy(notes.parentId);

  const liveReplies = await db
    .select({ parentId: notes.parentId, n: count() })
    .from(notes)
    .where(and(inArray(notes.parentId, ids), isNull(notes.deletedAt)))
    .groupBy(notes.parentId);

  const hiddenBy = new Map(hidden.map((h) => [h.parentId, h.n]));
  const liveBy = new Map(liveReplies.map((h) => [h.parentId, h.n]));
  return top
    .filter((note) => note.body !== null || (liveBy.get(note.id) ?? 0) > 0)
    .map((note) => ({
      ...note,
      // Deleted replies have nothing under them, so they just disappear.
      replies: replies
        .filter((r) => r.parentId === note.id && r.body !== null)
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
    .where(and(eq(characters.bookId, bookId), lte(characters.position, viewerProgress)))
    .orderBy(asc(characters.name));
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
        lte(characterTakes.position, viewerProgress),
      ),
    )
    .groupBy(characterTakes.characterId);
  const by = new Map(counts.map((c) => [c.characterId, c.n]));
  return rows.map((r) => ({ ...r, takes: by.get(r.id) ?? 0 }));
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
        lte(characters.position, viewerProgress),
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
    .where(and(eq(characterTakes.characterId, characterId), lte(characterTakes.position, viewerProgress)))
    .orderBy(asc(characterTakes.position), asc(characterTakes.createdAt));
}

export async function countHiddenTakes(characterId: string, viewerProgress: number) {
  return db.$count(
    characterTakes,
    and(eq(characterTakes.characterId, characterId), gt(characterTakes.position, viewerProgress)),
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
    .where(and(eq(quotes.bookId, bookId), lte(quotes.position, viewerProgress)))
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
        gt(notes.position, viewerProgress),
        isNull(notes.deletedAt),
      ),
    ),
    db.$count(characters, and(eq(characters.bookId, bookId), gt(characters.position, viewerProgress))),
    db.$count(quotes, and(eq(quotes.bookId, bookId), gt(quotes.position, viewerProgress))),
  ]);
  return { notes: notesAhead, characters: charactersAhead, quotes: quotesAhead };
}
