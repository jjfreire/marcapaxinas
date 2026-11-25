import "server-only";

import { z } from "zod";

import { getCurrentMember, type Member } from "@/lib/auth";
import { type Book, type Club, getClub } from "@/lib/data";
import { editableUntil, getBook, getProgress } from "@/lib/discussion";

// Shared checks for the discussion Server Actions. Each action re-reads
// the session and the viewer's progress from the database: nothing about
// who you are or how far you've read is trusted from the form.

export type Reader = { member: Member; book: Book; club: Club; progress: number };

export async function readerFor(bookId: string): Promise<Reader | null> {
  const member = await getCurrentMember();
  if (!member) return null;
  const [book, club] = await Promise.all([getBook(bookId), getClub()]);
  if (!book || !club) return null;
  return { member, book, club, progress: await getProgress(member.id, bookId) };
}

export const idSchema = z.uuid();
export const positionSchema = z.coerce.number().int().min(0);
export const pageSchema = z.coerce.number().int().min(1).max(10_000).optional();

// A position must be between `min` (0, or what it answers or describes)
// and the author's own progress.
export function positionError(position: number, min: number, progress: number) {
  if (position > progress) return "positionTooFar" as const;
  if (position < min) return "positionBeforeParent" as const;
  return null;
}

// Edits are only allowed within the club's edit window, by server time.
export function canStillEdit(createdAt: Date, club: Club) {
  return Date.now() < editableUntil(createdAt, club.editWindowMinutes).getTime();
}
