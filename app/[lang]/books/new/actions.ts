"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { books, members } from "@/db/schema";
import { locales } from "@/i18n/config";
import { getCurrentMember } from "@/lib/auth";
import { canAddBooks } from "@/lib/books";
import { getClub } from "@/lib/data";
import { fieldErrors, type FormState, formValues } from "@/lib/forms";

const schema = z.object({
  lang: z.enum(locales),
  title: z.string().min(1).max(200),
  author: z.string().min(1).max(200),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  pickedBy: z.uuid().optional(),
  length: z.coerce.number().int().min(1).max(10_000).optional(),
  meetingAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    .optional(),
  meetingPlace: z.string().max(200).optional(),
});

export async function createBook(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await getCurrentMember();
  const club = await getClub();
  if (!member || !club || !canAddBooks(member, club)) return { error: "forbidden" };
  const parsed = schema.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { lang, pickedBy, length, ...book } = parsed.data;

  // The book keeps the unit the club uses today; percent always runs to 100.
  const anchorUnit = club.anchorUnit;
  const bookLength = anchorUnit === "percent" ? 100 : length;
  if (!bookLength) return { error: "invalidForm", fields: { length: "required" } };

  if (pickedBy) {
    const exists = await db.$count(members, eq(members.id, pickedBy));
    if (!exists) return { error: "invalidForm", fields: { pickedBy: "invalid" } };
  }

  await db.insert(books).values({ ...book, pickedBy, createdBy: member.id, anchorUnit, length: bookLength });
  redirect(`/${lang}`);
}
