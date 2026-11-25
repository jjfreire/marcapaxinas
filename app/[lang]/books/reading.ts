"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { books, progress } from "@/db/schema";
import { getCurrentMember } from "@/lib/auth";

// Joining and leaving a book ("Apúntome"). Anyone in the club can join any
// book; leaving keeps the position and everything the member wrote.

const schema = z.object({ bookId: z.uuid() });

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
    .onConflictDoUpdate({ target: [progress.memberId, progress.bookId], set: { leftAt: null } });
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
  refresh();
}
