"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { books } from "@/db/schema";
import { locales } from "@/i18n/config";
import { getCurrentMember } from "@/lib/auth";
import { bookFields, type BookFormState, canManageBook, isMember, minBookLength } from "@/lib/books";
import { getBook, getProgress } from "@/lib/discussion";
import { fieldErrors, formValues, idSchema } from "@/lib/forms";
import { notify, quietly, readersOf } from "@/lib/notify";

import { recheckDeadline } from "@/lib/rating-reveal";

const bookId = idSchema;

// The book's creator and admins edit it. The anchor unit never changes
// (it would reinterpret every position), and the length can't drop below
// the highest position already used on it.
export async function editBook(id: string, _prev: BookFormState, formData: FormData): Promise<BookFormState> {
  const member = await getCurrentMember();
  const book = bookId.safeParse(id).success ? await getBook(id) : null;
  if (!member || !book || !canManageBook(member, book)) return { error: "notManager" };
  const parsed = bookFields.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { lang, pickedBy, length, meetingAt, meetingPlace, ...fields } = parsed.data;

  const newLength = book.anchorUnit === "percent" ? 100 : length;
  if (!newLength) return { error: "invalidForm", fields: { length: "required" } };
  // Keeping a picker who has since left the club is fine; choosing one isn't.
  if (pickedBy && pickedBy !== book.pickedBy && !(await isMember(pickedBy))) return { error: "invalidForm", fields: { pickedBy: "invalid" } };

  // Check and update together, so nothing is written past the new end in
  // between.
  const minLength = await db.transaction(async (tx) => {
    const min = await minBookLength(book.id, tx);
    if (newLength < min) return min;
    await tx
      .update(books)
      .set({
        ...fields,
        length: newLength,
        // Emptied fields are cleared, not left as they were.
        pickedBy: pickedBy ?? null,
        meetingAt: meetingAt ?? null,
        meetingPlace: meetingPlace ?? null,
      })
      .where(eq(books.id, book.id));
    return null;
  });
  if (minLength !== null) {
    // The minimum may come from content or a reader past the editor's own
    // progress (someone wrote there and moved back, or left): only say
    // where it is if the editor has read that far.
    const own = await getProgress(member.id, book.id);
    return minLength <= own
      ? { error: "lengthTooShort", fields: { length: "invalid" }, minLength }
      : { error: "lengthTooShortAhead", fields: { length: "invalid" } };
  }
  // Its readers hear when the meetup's date or place changes.
  if ((meetingAt ?? null) !== book.meetingAt || (meetingPlace ?? null) !== book.meetingPlace) {
    await quietly(async () =>
      notify(await readersOf(book.id, [member.id]), {
        kind: "meetupChanged",
        params: { title: fields.title, at: meetingAt ?? null, place: meetingAt ? (meetingPlace ?? null) : null },
        href: `/books/${book.id}`,
      }),
    );
  }
  // The ratings' deadline follows the meetup: due now, or blind again
  // (decided 2026-12-02).
  if ((meetingAt ?? null) !== book.meetingAt) await recheckDeadline(book.id);
  // Drop every cached page under this language (home, Books, the
  // book page): the client may hold a prefetched copy.
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/books/${book.id}`);
}

const deleteSchema = z.object({ lang: z.enum(locales), bookId });

// Deletes the book and everything in it: notes and replies, characters
// and their takes, quotes, progress and ratings all reference it with
// ON DELETE CASCADE (libSQL and Turso enforce foreign keys).
export async function deleteBook(formData: FormData) {
  const parsed = deleteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { lang, bookId: id } = parsed.data;
  const member = await getCurrentMember();
  const book = await getBook(id);
  if (!member || !book || !canManageBook(member, book)) return;
  await db.delete(books).where(eq(books.id, book.id));
  // Drop every cached page under this language (home, Books, the
  // book page): the client may hold a prefetched copy.
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/books`);
}
