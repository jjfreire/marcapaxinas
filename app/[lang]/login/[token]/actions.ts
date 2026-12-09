"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { locales } from "@/i18n/config";
import { redeemLoginLink, startSession } from "@/lib/auth";
import type { FormState } from "@/lib/forms";

const schema = z.object({ lang: z.enum(locales), token: z.string().min(1).max(100) });

// Consumes the one-time link. A POST from a button, not a GET on the
// link itself: chat apps fetch links to build previews, which would
// otherwise use them up.
export async function consumeLoginLink(_prev: FormState<"invalid">, formData: FormData): Promise<FormState<"invalid">> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid" };
  const { lang, token } = parsed.data;

  // Never a session for someone removed from the club.
  const memberId = await redeemLoginLink(token);
  if (!memberId) return { error: "invalid" };
  await startSession(memberId, lang);
  redirect(`/${lang}`);
}
