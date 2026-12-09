"use server";

import { isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { club, members } from "@/db/schema";
import { locales } from "@/i18n/config";
import { getCurrentMember, startSession } from "@/lib/auth";
import { isValidInviteCode } from "@/lib/invite";
import { avatars } from "@/lib/avatars";
import { fieldErrors, type FormState, formValues } from "@/lib/forms";
import { isTimeZone } from "@/lib/zoned";
import { fieldLimits } from "@/lib/limits";
import { memberNameKey } from "@/lib/names";

const schema = z.object({
  lang: z.enum(locales),
  code: z.string(),
  name: z.string().trim().min(1).max(fieldLimits.memberName),
  avatar: z.enum(avatars).optional(),
  clubName: z.string().min(1).max(fieldLimits.clubName).optional(),
  // The creator's browser zone, for a new club; anything odd is ignored.
  timeZone: z.string().max(64).optional(),
});

export type JoinError = "invalidForm" | "invalidInvite" | "nameTaken";

export async function join(_prev: FormState<JoinError>, formData: FormData): Promise<FormState<JoinError>> {
  const parsed = schema.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { lang, code, name, avatar, clubName } = parsed.data;
  const timeZone = parsed.data.timeZone && isTimeZone(parsed.data.timeZone) ? parsed.data.timeZone : undefined;

  if (!(await isValidInviteCode(code))) return { error: "invalidInvite" };
  if (await getCurrentMember()) redirect(`/${lang}`);

  // The first member creates the club and becomes its admin.
  const memberId = await db.transaction(async (tx) => {
    const isFirst = (await tx.$count(members)) === 0;
    // Unique among members still in the club; removed ones may share it.
    const active = await tx.select({ name: members.name }).from(members).where(isNull(members.removedAt));
    if (active.some((m) => memberNameKey(m.name) === memberNameKey(name))) return "nameTaken" as const;
    if (isFirst) {
      if (!clubName) return null;
      // Upsert: a club row can outlive its members (e.g. a DB reset by hand).
      await tx
        .insert(club)
        .values({ name: clubName, timeZone })
        .onConflictDoUpdate({ target: club.id, set: { name: clubName, ...(timeZone && { timeZone }) } });
    }
    const [member] = await tx
      .insert(members)
      .values({ name, avatar, isAdmin: isFirst, locale: lang })
      .returning({ id: members.id });
    return member.id;
  });
  if (memberId === "nameTaken") return { error: "nameTaken" };
  if (!memberId) return { error: "invalidForm", fields: { clubName: "required" } };

  await startSession(memberId, lang);
  redirect(`/${lang}`);
}
