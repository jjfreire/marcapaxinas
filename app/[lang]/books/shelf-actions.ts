"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { progress } from "@/db/schema";
import { locales } from "@/i18n/config";
import { getCurrentMember } from "@/lib/auth";
import { idSchema } from "@/lib/forms";

import { joinBook } from "./reading-actions";

// "Léelo ahora" on a shelf card (M6, reading late): join the book with
// the usual action, then go to it. The spoiler rule unlocks what the club
// wrote as the late reader moves on.
const schema = z.object({ lang: z.enum(locales), bookId: idSchema });

export async function readNow(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { lang, bookId } = parsed.data;
  await joinBook(formData);
  // Not joined (the book was deleted meanwhile): stay on the shelf rather
  // than going to a page that isn't there.
  const joined = await db.$count(
    progress,
    and(eq(progress.memberId, member.id), eq(progress.bookId, bookId), isNull(progress.leftAt)),
  );
  if (joined === 0) {
    refresh();
    return;
  }
  // Or the client may show a prefetched, stale copy of the book (CLAUDE.md).
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/books/${bookId}`);
}
