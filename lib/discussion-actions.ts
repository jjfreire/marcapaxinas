import "server-only";

import { z } from "zod";

import { getCurrentMember, type Member } from "@/lib/auth";
import { type Book, type Club, getClub } from "@/lib/data";
import { withinEditWindow, getBook, getReading } from "@/lib/discussion";
import { fieldLimits } from "@/lib/limits";
import { idSchema } from "@/lib/forms";

// Shared checks for the discussion Server Actions. Each action re-reads
// the session and the viewer's progress from the database: nothing about
// who you are or how far you've read is trusted from the form.

// The viewer of a book, as an action sees them (a reader or not).
export type BookViewer = {
  member: Member;
  book: Book;
  club: Club;
  progress: number;
  // Joined the book (and hasn't left): only readers write in it.
  isReader: boolean;
};

export async function readerFor(bookId: string): Promise<BookViewer | null> {
  const member = await getCurrentMember();
  if (!member) return null;
  const [book, club, reading] = await Promise.all([
    getBook(bookId),
    getClub(),
    getReading(member.id, bookId),
  ]);
  if (!book || !club) return null;
  return { member, book, club, progress: reading.position, isReader: reading.isReader };
}

// For actions that add something to a book: the viewer must be one of its
// readers. Editing or deleting your own things doesn't need it, so leaving
// a book never strands what you wrote.
export async function writerFor(bookId: string): Promise<BookViewer | null> {
  const reader = await readerFor(bookId);
  return reader?.isReader ? reader : null;
}

// Ids bound into an action on the page (`editNote.bind(null, bookId,
// noteId)`): all valid, or null, so a forged one is "not allowed" rather
// than a thrown error (a 500).
export function validIds<K extends string>(ids: Record<K, string>): Record<K, string> | null {
  return Object.values<string>(ids).every((id) => idSchema.safeParse(id).success) ? ids : null;
}
export const positionSchema = z.coerce.number().int().min(0);
export const pageSchema = z.coerce.number().int().min(1).max(fieldLimits.bookLength).optional();

// A position must be between `min` (0, or what it answers or describes)
// and the author's own progress.
export type PositionError = "positionTooFar" | "positionBeforeParent";

// What editing or deleting your own note, take, quote or reflection can
// answer (AuthorControls has a message for each).
export type EditError = "editExpired" | "notAllowed" | "saveFailed";
export type DeleteError = "notAllowed";

export function positionError(position: number, min: number, progress: number): PositionError | null {
  if (position > progress) return "positionTooFar";
  if (position < min) return "positionBeforeParent";
  return null;
}

// Edits are only allowed within the club's edit window, by server time.
export function canStillEdit(createdAt: Date, club: Club) {
  return withinEditWindow(createdAt, club.editWindowMinutes, new Date());
}
