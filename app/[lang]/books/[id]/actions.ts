"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { limits, notes } from "@/db/schema";
import {
  canStillEdit,
  idSchema,
  pageSchema,
  positionError,
  positionSchema,
  readerFor,
  writerFor,
} from "@/lib/discussion-actions";
import { type FormState, formValues } from "@/lib/forms";

const createSchema = z.object({
  bookId: idSchema,
  parentId: idSchema.optional(),
  position: positionSchema,
  page: pageSchema,
  body: z.string().min(1).max(limits.note),
});

// A note, or a reply when `parentId` is set.
export async function createNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = createSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { bookId, parentId, position, page, body } = parsed.data;

  const reader = await writerFor(bookId);
  if (!reader) return { error: "notAllowed" };

  let min = 0;
  if (parentId) {
    // Replies go one level deep, under a live note the author can see.
    const [parent] = await db
      .select({ position: notes.position })
      .from(notes)
      .where(
        and(
          eq(notes.id, parentId),
          eq(notes.bookId, bookId),
          isNull(notes.parentId),
          isNull(notes.deletedAt),
        ),
      );
    if (!parent || parent.position > reader.progress) return { error: "notAllowed" };
    min = parent.position;
  }
  const error = positionError(position, min, reader.progress);
  if (error) return { error };

  await db.insert(notes).values({
    bookId,
    memberId: reader.member.id,
    parentId,
    position,
    page: reader.book.anchorUnit === "chapter" ? page : undefined,
    body,
  });
  refresh();
  return { ok: true, nonce: Date.now() };
}

const editSchema = z.object({ text: z.string().trim().min(1).max(limits.note) });

// Bound on the page: `editNote.bind(null, bookId, noteId)`.
export async function editNote(
  bookId: string,
  noteId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = editSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "saveFailed" };
  const reader = await readerFor(idSchema.parse(bookId));
  if (!reader) return { error: "notAllowed" };
  const [note] = await db
    .select({ memberId: notes.memberId, createdAt: notes.createdAt })
    .from(notes)
    .where(and(eq(notes.id, idSchema.parse(noteId)), eq(notes.bookId, bookId), isNull(notes.deletedAt)));
  if (!note || note.memberId !== reader.member.id) return { error: "notAllowed" };
  if (!canStillEdit(note.createdAt, reader.club)) return { error: "editExpired" };
  await db.update(notes).set({ body: parsed.data.text, editedAt: new Date() }).where(eq(notes.id, noteId));
  refresh();
  return { ok: true, nonce: Date.now() };
}

// Soft delete: the text is overwritten with NULL; replies stay.
export async function deleteNote(bookId: string, noteId: string): Promise<FormState> {
  const reader = await readerFor(idSchema.parse(bookId));
  if (!reader) return { error: "notAllowed" };
  await db
    .update(notes)
    .set({ body: null, deletedAt: new Date() })
    .where(
      and(
        eq(notes.id, idSchema.parse(noteId)),
        eq(notes.bookId, bookId),
        eq(notes.memberId, reader.member.id),
        isNull(notes.deletedAt),
      ),
    );
  refresh();
  return { ok: true, nonce: Date.now() };
}
