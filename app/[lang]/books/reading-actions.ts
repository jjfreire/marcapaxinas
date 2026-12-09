"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { books, progress, spoilerPeeks } from "@/db/schema";
import { getCurrentMember } from "@/lib/auth";
import { rejoinedAt } from "@/lib/club-reading";
import { idSchema } from "@/lib/forms";


// Joining and leaving a book ("Apúntome"). Anyone in the club can join any
// book; leaving keeps the position and everything the member wrote.
//
// Someone who doesn't read a book can also choose to see all of it, with
// spoilers (peekBook), and undo it (unpeekBook). Joining undoes it too, so
// a member who starts reading is back behind their own progress.

const schema = z.object({ bookId: idSchema });

export async function joinBook(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { bookId } = parsed.data;
  const [book] = await db.select({ id: books.id }).from(books).where(eq(books.id, bookId));
  if (!book) return;
  await db
    .insert(progress)
    .values({ memberId: member.id, bookId })
    .onConflictDoUpdate({
      target: [progress.memberId, progress.bookId],
      set: { leftAt: null, joinedAt: await rejoinedAt(bookId, new Date()) },
    });
  await clearPeek(member.id, bookId);
  refresh();
}

export async function leaveBook(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { bookId } = parsed.data;
  await db
    .update(progress)
    .set({ leftAt: new Date() })
    .where(and(eq(progress.memberId, member.id), eq(progress.bookId, bookId)));
  // No reveal check (2026-12-09): if their score was the only one
  // missing, leaving would show the blind scores to someone who never
  // rated. The deadline or an admin reveals it; leaving the club still
  // re-checks (lib/members.ts callers), since then they see nothing.
  // Leaving never starts with the whole book visible: a choice made from a
  // stale tab while joining would otherwise survive.
  await clearPeek(member.id, bookId);
  refresh();
}

export async function peekBook(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { bookId } = parsed.data;
  const [book] = await db.select({ id: books.id }).from(books).where(eq(books.id, bookId));
  if (!book) return;
  // Readers see up to their own progress; this is only for non-readers.
  const [row] = await db
    .select({ leftAt: progress.leftAt })
    .from(progress)
    .where(and(eq(progress.memberId, member.id), eq(progress.bookId, bookId)));
  if (row && row.leftAt === null) return;
  await db.insert(spoilerPeeks).values({ memberId: member.id, bookId }).onConflictDoNothing();
  refresh();
}

export async function unpeekBook(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  await clearPeek(member.id, parsed.data.bookId);
  refresh();
}

async function clearPeek(memberId: string, bookId: string) {
  await db
    .delete(spoilerPeeks)
    .where(and(eq(spoilerPeeks.memberId, memberId), eq(spoilerPeeks.bookId, bookId)));
}
