"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { books, progress } from "@/db/schema";
import { getCurrentMember } from "@/lib/auth";
import { bookFields, type BookFormState, canAddBooks, isMember } from "@/lib/books";
import { getClub } from "@/lib/data";
import { fieldErrors, formValues } from "@/lib/forms";

export async function createBook(_prev: BookFormState, formData: FormData): Promise<BookFormState> {
  const member = await getCurrentMember();
  const club = await getClub();
  if (!member || !club || !canAddBooks(member, club)) return { error: "forbidden" };
  const parsed = bookFields.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { lang, pickedBy, length, ...book } = parsed.data;

  // The book keeps the unit the club uses today; percent always runs to 100.
  const anchorUnit = club.anchorUnit;
  const bookLength = anchorUnit === "percent" ? 100 : length;
  if (!bookLength) return { error: "invalidForm", fields: { length: "required" } };
  if (pickedBy && !(await isMember(pickedBy))) return { error: "invalidForm", fields: { pickedBy: "invalid" } };

  const [created] = await db
    .insert(books)
    .values({ ...book, pickedBy, createdBy: member.id, anchorUnit, length: bookLength })
    .returning({ id: books.id });
  // Whoever adds a book almost always reads it, so they join it; they can
  // leave it from the book page (decided 2026-11-25).
  await db.insert(progress).values({ memberId: member.id, bookId: created.id });
  // Drop every cached page under this language (home, Books, the
  // book page): the client may hold a prefetched copy.
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}`);
}
