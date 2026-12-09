"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { books, progress } from "@/db/schema";
import { getCurrentMember } from "@/lib/auth";
import { bookFields, type BookFormState, canAddBooks, isMember } from "@/lib/books";
import { newBookCloth } from "@/lib/cloth";
import { currentMonth, getClub } from "@/lib/data";
import { fieldErrors, formValues } from "@/lib/forms";
import { everyoneBut, notify, quietly } from "@/lib/notify";
import { nextMonth } from "@/lib/format";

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

  // The cloth is picked and the book inserted in one write transaction:
  // two books created at once can't both take the same cloth.
  const id = crypto.randomUUID();
  const created = await db.transaction(async (tx) => {
    const cloth = await newBookCloth(tx, id, book.month);
    const [row] = await tx
      .insert(books)
      .values({ ...book, id, cloth, pickedBy, createdBy: member.id, anchorUnit, length: bookLength })
      .returning({ id: books.id });
    return row;
  });
  // Whoever adds a book almost always reads it, so they join it; they can
  // leave it from the book page (decided 2026-11-25).
  await db.insert(progress).values({ memberId: member.id, bookId: created.id });
  // Everyone hears of a book for this month or the next, to join it.
  const thisMonth = await currentMonth(club.timeZone);
  if (book.month >= thisMonth && book.month <= nextMonth(thisMonth)) {
    await quietly(async () =>
      notify(await everyoneBut(member.id), {
        kind: "bookAdded",
        params: { title: book.title, month: book.month },
        href: `/books/${created.id}`,
      }),
    );
  }
  // Drop every cached page under this language (home, Books, the
  // book page): the client may hold a prefetched copy.
  revalidatePath(`/${lang}`, "layout");
  // Open what was just made (2026-11-30).
  redirect(`/${lang}/books/${created.id}`);
}
