"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { loginLinks } from "@/db/schema";
import { locales } from "@/i18n/config";
import { hashToken, startSession } from "@/lib/auth";
import type { FormState } from "@/lib/forms";

const schema = z.object({ lang: z.enum(locales), token: z.string().min(1).max(100) });

// Consumes the one-time link. A POST from a button, not a GET on the
// link itself: chat apps fetch links to build previews, which would
// otherwise use them up.
export async function consumeLoginLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid" };
  const { lang, token } = parsed.data;

  const [link] = await db
    .update(loginLinks)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(loginLinks.tokenHash, hashToken(token)),
        isNull(loginLinks.usedAt),
        gt(loginLinks.expiresAt, new Date()),
      ),
    )
    .returning({ memberId: loginLinks.memberId });
  if (!link) return { error: "invalid" };

  await startSession(link.memberId, lang);
  redirect(`/${lang}`);
}
