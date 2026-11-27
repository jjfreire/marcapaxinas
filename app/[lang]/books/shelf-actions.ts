"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { locales } from "@/i18n/config";
import { getCurrentMember } from "@/lib/auth";

import { joinBook } from "./reading";

// "Léelo ahora" on a shelf card (M6, reading late): join the book with
// the usual action, then go to it. The spoiler rule unlocks what the club
// wrote as the late reader moves on.
const schema = z.object({ lang: z.enum(locales), bookId: z.uuid() });

export async function readNow(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { lang, bookId } = parsed.data;
  await joinBook(formData);
  // Or the client may show a prefetched, stale copy of the book (CLAUDE.md).
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/books/${bookId}`);
}
