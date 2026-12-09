"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { loginLinks, members } from "@/db/schema";
import { defaultLocale, type Locale, locales } from "@/i18n/config";
import {
  endSession,
  getCurrentMember,
  hashToken,
  newToken,
  rememberLocale,
} from "@/lib/auth";
import { leaveClub } from "@/lib/members";

import { recheckReveals } from "@/lib/rating-reveal";

const LINK_MINUTES = 15;
const langSchema = z.enum(locales);
// The form's language, or the default one for a forged form: these
// actions still do their job (log out, leave) and redirect somewhere real.
const langOf = (value: unknown): Locale => {
  const parsed = langSchema.safeParse(value);
  return parsed.success ? parsed.data : defaultLocale;
};

export async function setLanguage(formData: FormData) {
  const lang = langOf(formData.get("lang"));
  const member = await getCurrentMember();
  if (!member) redirect(`/${lang}`);
  await db.update(members).set({ locale: lang }).where(eq(members.id, member.id));
  await rememberLocale(lang);
  redirect(`/${lang}/me`);
}

// Returns the path of a fresh one-time login link for the current member.
// The token is shown once and only its hash is stored.
export async function createLoginLink(lang: string): Promise<{ path: string } | null> {
  const parsed = langSchema.safeParse(lang);
  if (!parsed.success) return null;
  const locale = parsed.data;
  const member = await getCurrentMember();
  if (!member) return null;
  const token = newToken();
  await db.insert(loginLinks).values({
    tokenHash: hashToken(token),
    memberId: member.id,
    expiresAt: new Date(Date.now() + LINK_MINUTES * 60_000),
  });
  return { path: `/${locale}/login/${token}` };
}

export async function logout(formData: FormData) {
  const lang = langOf(formData.get("lang"));
  await endSession();
  redirect(`/${lang}`);
}

// Leaving the club is a soft removal of yourself (lib/members.ts): it ends
// the session on every device. The only member left can't leave; the page
// explains why, and leaveClub re-checks it.
export async function leave(formData: FormData) {
  const lang = langOf(formData.get("lang"));
  const member = await getCurrentMember();
  if (!member) redirect(`/${lang}`);
  if (!(await leaveClub(member.id))) redirect(`/${lang}/me`);
  await recheckReveals({ memberId: member.id });
  await endSession();
  redirect(`/${lang}`);
}
