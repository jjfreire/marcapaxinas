"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { limits, reflections } from "@/db/schema";
import { type DeleteError, type EditError, readerFor, writerFor } from "@/lib/discussion-actions";
import { type FormState, formValues, idSchema } from "@/lib/forms";
import { notifyBookNews } from "@/lib/notify";
import { atEnd } from "@/lib/spoilers";

const bodySchema = z.string().trim().min(1).max(limits.reflection);

type CreateReflectionError = "alreadyWritten" | "notAllowed" | "notFinished" | "saveFailed";

// A reader who has finished the book leaves their final reflection (one).
export async function createReflection(_prev: FormState<CreateReflectionError>, formData: FormData): Promise<FormState<CreateReflectionError>> {
  const parsed = z.object({ bookId: idSchema, body: bodySchema }).safeParse(formValues(formData));
  if (!parsed.success) return { error: "saveFailed" };
  const { bookId, body } = parsed.data;
  const reader = await writerFor(bookId);
  if (!reader) return { error: "notAllowed" };
  if (!atEnd(reader.progress, reader.book.length)) return { error: "notFinished" };
  const inserted = await db
    .insert(reflections)
    .values({ bookId, memberId: reader.member.id, body })
    .onConflictDoNothing()
    .returning({ id: reflections.id });
  if (inserted.length === 0) return { error: "alreadyWritten" };
  // News for those who finished it too: it sits at the book's end.
  await notifyBookNews(reader.book, reader.member.id, reader.book.length);
  refresh();
  return { ok: true, nonce: Date.now() };
}

async function own(bookId: string, reflectionId: string) {
  const ids = z.object({ bookId: idSchema, reflectionId: idSchema }).safeParse({ bookId, reflectionId });
  if (!ids.success) return null;
  const reader = await readerFor(ids.data.bookId);
  if (!reader) return null;
  const [row] = await db
    .select({ id: reflections.id, memberId: reflections.memberId })
    .from(reflections)
    .where(and(eq(reflections.id, ids.data.reflectionId), eq(reflections.bookId, ids.data.bookId)));
  return row && row.memberId === reader.member.id ? row : null;
}

// Its author edits it any time (no edit window: ideas ripen). Bound on
// the page: `editReflection.bind(null, bookId, reflectionId)`.
export async function editReflection(
  bookId: string,
  reflectionId: string,
  _prev: FormState<EditError>,
  formData: FormData,
): Promise<FormState<EditError>> {
  const parsed = z.object({ text: bodySchema }).safeParse(formValues(formData));
  if (!parsed.success) return { error: "saveFailed" };
  const row = await own(bookId, reflectionId);
  if (!row) return { error: "notAllowed" };
  await db.update(reflections).set({ body: parsed.data.text, editedAt: new Date() }).where(eq(reflections.id, row.id));
  refresh();
  return { ok: true, nonce: Date.now() };
}

export async function deleteReflection(bookId: string, reflectionId: string): Promise<FormState<DeleteError>> {
  const row = await own(bookId, reflectionId);
  if (!row) return { error: "notAllowed" };
  await db.delete(reflections).where(eq(reflections.id, row.id));
  refresh();
  return { ok: true, nonce: Date.now() };
}
