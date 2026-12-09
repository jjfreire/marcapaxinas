"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { anchorUnits, bookAdders, club } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { fieldErrors, type FormState, formValues } from "@/lib/forms";
import { isTimeZone } from "@/lib/zoned";
import { fieldLimits } from "@/lib/limits";

const schema = z.object({
  name: z.string().min(1).max(fieldLimits.clubName),
  anchorUnit: z.enum(anchorUnits),
  editWindowMinutes: z.coerce.number().int().min(0).max(120),
  booksAddedBy: z.enum(bookAdders),
  timeZone: z.string().max(64).refine(isTimeZone),
});

export type SaveClubError = "forbidden" | "invalidForm";

export async function saveClub(_prev: FormState<SaveClubError>, formData: FormData): Promise<FormState<SaveClubError>> {
  if (!(await requireAdmin())) return { error: "forbidden" };
  const parsed = schema.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  await db.update(club).set(parsed.data);
  refresh();
  return { ok: true };
}
