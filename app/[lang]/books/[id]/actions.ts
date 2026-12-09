"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { limits, notes } from "@/db/schema";
import { locales } from "@/i18n/config";
import { canStillEdit, type DeleteError, type EditError, pageSchema, type PositionError, positionError, positionSchema, readerFor, validIds, writerFor } from "@/lib/discussion-actions";
import { type FormState, formValues, idSchema } from "@/lib/forms";
import { notify, notifyBookNews, quietly, readersAt } from "@/lib/notify";
import { canSee } from "@/lib/spoilers";

const createSchema = z.object({
  lang: z.enum(locales),
  bookId: idSchema,
  parentId: idSchema.optional(),
  position: positionSchema,
  page: pageSchema,
  body: z.string().min(1).max(limits.note),
});

type CreateNoteError = "invalidForm" | "notAllowed" | PositionError;

// A note, or a reply when `parentId` is set.
export async function createNote(_prev: FormState<CreateNoteError>, formData: FormData): Promise<FormState<CreateNoteError>> {
  const parsed = createSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { lang, bookId, parentId, position, page, body } = parsed.data;

  const reader = await writerFor(bookId);
  if (!reader) return { error: "notAllowed" };

  let min = 0;
  let parentAuthor: string | null = null;
  if (parentId) {
    // Replies go one level deep, under a live note the author can see.
    const [parent] = await db
      .select({ position: notes.position, memberId: notes.memberId })
      .from(notes)
      .where(
        and(
          eq(notes.id, parentId),
          eq(notes.bookId, bookId),
          isNull(notes.parentId),
          isNull(notes.deletedAt),
        ),
      );
    if (!parent || !canSee(parent.position, reader.progress)) return { error: "notAllowed" };
    min = parent.position;
    parentAuthor = parent.memberId;
  }
  const error = positionError(position, min, reader.progress);
  if (error) return { error };

  const [created] = await db
    .insert(notes)
    .values({
      bookId,
      memberId: reader.member.id,
      parentId,
      position,
      page: reader.book.anchorUnit === "chapter" ? page : undefined,
      body,
    })
    .returning({ id: notes.id });
  // The note's author hears of a reply they can see (they've reached its
  // position); the other readers who have, of "something new".
  // (Whoever has replies turned off still hears of it as news.)
  let replied: string[] = [];
  if (parentAuthor && parentAuthor !== reader.member.id) {
    const author = parentAuthor;
    await quietly(async () => {
      const canSee = (await readersAt(bookId, position, [])).includes(author);
      if (!canSee) return;
      replied = await notify([author], {
        kind: "reply",
        // `by` finds it again if the replier is deleted for good.
        params: { name: reader.member.name, by: reader.member.id, title: reader.book.title },
        // Straight to the thread, also past the first page of notes:
        // only ids, never what was written.
        href: `/books/${bookId}/notes/${min}?note=${parentId}`,
      });
    });
  }
  await notifyBookNews(reader.book, reader.member.id, position, replied);
  if (parentId) {
    // A reply stays where it was written: the form folds, the page refreshes.
    refresh();
    return { ok: true, nonce: Date.now() };
  }
  // A new note opens its position's page with it focused, wherever it was
  // anchored ("Ir a su capítulo", 2026-11-30). The whole layout is marked
  // stale so the client doesn't show a prefetched copy without it.
  revalidatePath(`/${lang}`, "layout");
  return { ok: true, nonce: Date.now(), href: `/${lang}/books/${bookId}/notes/${position}?note=${created.id}&posted=1` };
}

const editSchema = z.object({ text: z.string().trim().min(1).max(limits.note) });

// Bound on the page: `editNote.bind(null, bookId, noteId)`.
export async function editNote(
  bookId: string,
  noteId: string,
  _prev: FormState<EditError>,
  formData: FormData,
): Promise<FormState<EditError>> {
  const parsed = editSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "saveFailed" };
  if (!validIds({ bookId, noteId })) return { error: "notAllowed" };
  const reader = await readerFor(bookId);
  if (!reader) return { error: "notAllowed" };
  const [note] = await db
    .select({ memberId: notes.memberId, createdAt: notes.createdAt })
    .from(notes)
    .where(and(eq(notes.id, noteId), eq(notes.bookId, bookId), isNull(notes.deletedAt)));
  if (!note || note.memberId !== reader.member.id) return { error: "notAllowed" };
  if (!canStillEdit(note.createdAt, reader.club)) return { error: "editExpired" };
  await db.update(notes).set({ body: parsed.data.text, editedAt: new Date() }).where(eq(notes.id, noteId));
  refresh();
  return { ok: true, nonce: Date.now() };
}

// Soft delete: the text is overwritten with NULL; replies stay.
export async function deleteNote(bookId: string, noteId: string): Promise<FormState<DeleteError>> {
  if (!validIds({ bookId, noteId })) return { error: "notAllowed" };
  const reader = await readerFor(bookId);
  if (!reader) return { error: "notAllowed" };
  await db
    .update(notes)
    .set({ body: null, deletedAt: new Date() })
    .where(
      and(
        eq(notes.id, noteId),
        eq(notes.bookId, bookId),
        eq(notes.memberId, reader.member.id),
        isNull(notes.deletedAt),
      ),
    );
  refresh();
  return { ok: true, nonce: Date.now() };
}
