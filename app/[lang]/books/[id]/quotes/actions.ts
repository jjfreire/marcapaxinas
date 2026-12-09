"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { limits, quotes } from "@/db/schema";
import { canStillEdit, type DeleteError, type EditError, pageSchema, type PositionError, positionError, positionSchema, readerFor, validIds, writerFor } from "@/lib/discussion-actions";
import { type FormState, formValues, idSchema } from "@/lib/forms";
import { notifyBookNews } from "@/lib/notify";

const createSchema = z.object({
  bookId: idSchema,
  text: z.string().min(1).max(limits.quote),
  page: pageSchema,
  position: positionSchema,
});

type CreateQuoteError = "invalidForm" | "notAllowed" | PositionError;

export async function createQuote(_prev: FormState<CreateQuoteError>, formData: FormData): Promise<FormState<CreateQuoteError>> {
  const parsed = createSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { bookId, text, page, position } = parsed.data;
  const reader = await writerFor(bookId);
  if (!reader) return { error: "notAllowed" };
  const error = positionError(position, 0, reader.progress);
  if (error) return { error };
  // The page in your edition only means something on a book anchored by
  // chapter (the form only asks then), as for notes.
  await db.insert(quotes).values({
    bookId,
    memberId: reader.member.id,
    text,
    page: reader.book.anchorUnit === "chapter" ? page : undefined,
    position,
  });
  await notifyBookNews(reader.book, reader.member.id, position);
  refresh();
  return { ok: true, nonce: Date.now() };
}

async function ownQuote(bookId: string, quoteId: string) {
  if (!validIds({ bookId, quoteId })) return null;
  const reader = await readerFor(bookId);
  if (!reader) return null;
  const [quote] = await db
    .select({ id: quotes.id, memberId: quotes.memberId, createdAt: quotes.createdAt })
    .from(quotes)
    .where(and(eq(quotes.id, quoteId), eq(quotes.bookId, bookId)));
  return quote && quote.memberId === reader.member.id ? { reader, quote } : null;
}

const editSchema = z.object({ text: z.string().trim().min(1).max(limits.quote) });

export async function editQuote(
  bookId: string,
  quoteId: string,
  _prev: FormState<EditError>,
  formData: FormData,
): Promise<FormState<EditError>> {
  const parsed = editSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "saveFailed" };
  const own = await ownQuote(bookId, quoteId);
  if (!own) return { error: "notAllowed" };
  if (!canStillEdit(own.quote.createdAt, own.reader.club)) return { error: "editExpired" };
  await db.update(quotes).set({ text: parsed.data.text, editedAt: new Date() }).where(eq(quotes.id, own.quote.id));
  refresh();
  return { ok: true, nonce: Date.now() };
}

// Nobody replies to quotes, so deleting removes the row.
export async function deleteQuote(bookId: string, quoteId: string): Promise<FormState<DeleteError>> {
  const own = await ownQuote(bookId, quoteId);
  if (!own) return { error: "notAllowed" };
  await db.delete(quotes).where(eq(quotes.id, own.quote.id));
  refresh();
  return { ok: true, nonce: Date.now() };
}
