import "server-only";

import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { type Db, db } from "@/db";
import { characters, characterTakes, members, notes, progress, quotes, reflections } from "@/db/schema";
import { locales } from "@/i18n/config";
import type { Member } from "@/lib/auth";
import type { Book, Club } from "@/lib/data";
import { type FormState, idSchema, monthSchema, wallTimeSchema } from "@/lib/forms";
import { fieldLimits } from "@/lib/limits";

// Who may do what with books (decided 2026-11-25). Server Actions call
// these after re-reading the session; pages call them to decide what to
// show.

export function canAddBooks(member: Member, club: Club) {
  return member.isAdmin || club.booksAddedBy === "everyone";
}

// Edit or delete a book: whoever added it, and admins.
export function canManageBook(member: Member, book: Pick<Book, "createdBy">) {
  return member.isAdmin || (book.createdBy !== null && book.createdBy === member.id);
}

// The shortest length a book can be edited down to: the highest position
// anything on it already uses (notes and replies not deleted, characters
// and their takes, quotes, and every member's progress, including readers
// who left). It can lie past the caller's own progress: don't show it to
// them unless they have read that far (see editBook).
// At least 1. Pass a transaction to check and update atomically.
export async function minBookLength(bookId: string, tx: Db = db): Promise<number> {
  const [row] = await tx.all<{ max: number | null }>(sql`
    SELECT max(position) AS max FROM (
      SELECT ${notes.position} AS position FROM ${notes}
        WHERE ${notes.bookId} = ${bookId} AND ${notes.deletedAt} IS NULL
      UNION ALL SELECT ${characters.position} FROM ${characters} WHERE ${characters.bookId} = ${bookId}
      UNION ALL SELECT ${characterTakes.position} FROM ${characterTakes}
        JOIN ${characters} ON ${characters.id} = ${characterTakes.characterId}
        WHERE ${characters.bookId} = ${bookId}
      UNION ALL SELECT ${quotes.position} FROM ${quotes} WHERE ${quotes.bookId} = ${bookId}
      UNION ALL SELECT ${progress.position} FROM ${progress} WHERE ${progress.bookId} = ${bookId}
    )`);
  return Math.max(1, Number(row?.max ?? 0));
}

// What deleting a book takes with it, as counts only (never content):
// notes and replies that still have text, characters (their takes go
// with them) and quotes. Numbers, like the "more ahead" counts.
export type ContentCount = { notes: number; characters: number; quotes: number; reflections: number };

export async function countBookContent(bookId: string): Promise<ContentCount> {
  return (await countBooksContent([bookId])).get(bookId)!;
}

// The same for many books, in four queries whatever their number.
export async function countBooksContent(bookIds: string[]): Promise<Map<string, ContentCount>> {
  const out = new Map(bookIds.map((id): [string, ContentCount] => [id, { notes: 0, characters: 0, quotes: 0, reflections: 0 }]));
  if (bookIds.length === 0) return out;
  const per = (rows: { bookId: string; n: number }[], key: keyof ContentCount) => {
    for (const r of rows) out.get(r.bookId)![key] = r.n;
  };
  const [noteRows, characterRows, quoteRows, reflectionRows] = await Promise.all([
    db
      .select({ bookId: notes.bookId, n: count() })
      .from(notes)
      .where(and(inArray(notes.bookId, bookIds), isNull(notes.deletedAt)))
      .groupBy(notes.bookId),
    db.select({ bookId: characters.bookId, n: count() }).from(characters).where(inArray(characters.bookId, bookIds)).groupBy(characters.bookId),
    db.select({ bookId: quotes.bookId, n: count() }).from(quotes).where(inArray(quotes.bookId, bookIds)).groupBy(quotes.bookId),
    db
      .select({ bookId: reflections.bookId, n: count() })
      .from(reflections)
      .where(inArray(reflections.bookId, bookIds))
      .groupBy(reflections.bookId),
  ]);
  per(noteRows, "notes");
  per(characterRows, "characters");
  per(quoteRows, "quotes");
  per(reflectionRows, "reflections");
  return out;
}

// The fields of the book form, shared by adding and editing a book.
export const bookFields = z.object({
  lang: z.enum(locales),
  title: z.string().min(1).max(fieldLimits.title),
  author: z.string().min(1).max(fieldLimits.author),
  month: monthSchema,
  pickedBy: idSchema.optional(),
  length: z.coerce.number().int().min(1).max(fieldLimits.bookLength).optional(),
  meetingAt: wallTimeSchema.optional(),
  meetingPlace: z.string().max(fieldLimits.place).optional(),
});

// What the book form's actions return: `minLength` comes with the
// "lengthTooShort" error, so the form can say how short it may be, only
// when the editor has read that far ("lengthTooShortAhead" otherwise).
export type BookFormError = "forbidden" | "invalidForm" | "lengthTooShort" | "lengthTooShortAhead" | "notManager";
export type BookFormState = FormState<BookFormError> & { minLength?: number };

// Who picked it must be a member of the club (not removed).
export async function isMember(memberId: string) {
  return (await db.$count(members, and(eq(members.id, memberId), isNull(members.removedAt)))) > 0;
}
