"use server";

import { eq, isNull, and } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { books, ratings } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { getCurrentMember } from "@/lib/auth";
import { getClub } from "@/lib/data";
import { idSchema } from "@/lib/discussion-actions";
import { type FormState, formValues } from "@/lib/forms";

import { ratingState } from "./state";

// Every action re-reads the session (and the admin role for the reveal)
// and decides the phase inside one write transaction (libsql's are BEGIN
// IMMEDIATE): a blind score can't land after the reveal, and the last
// club rater's score reveals the rating in the same transaction.

const rateSchema = z.object({ bookId: idSchema, score: z.coerce.number().int().min(1).max(10) });

export async function rateBook(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await getCurrentMember();
  const club = await getClub();
  if (!member || !club) return { error: "notAllowed" };
  const parsed = rateSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { bookId, score } = parsed.data;

  let result: FormState;
  try {
    result = await db.transaction(async (tx) => {
      const state = await ratingState(bookId, member.id, club.timeZone, tx);
      if (!state || !state.canRate) return { error: state?.revealed ? "revealed" : "notAllowed" };
      const later = state.canRate === "later";
      await tx
        .insert(ratings)
        .values({ memberId: member.id, bookId, score, later })
        .onConflictDoUpdate({ target: [ratings.memberId, ratings.bookId], set: { score, later } });
      if (!later) {
        // The last club rater's score reveals it.
        const after = await ratingState(bookId, member.id, club.timeZone, tx);
        if (after && after.rated >= after.raters) {
          await tx
            .update(books)
            .set({ ratingsRevealedAt: new Date() })
            .where(and(eq(books.id, bookId), isNull(books.ratingsRevealedAt)));
        }
      }
      return { ok: true, nonce: Date.now() };
    });
  } catch {
    return { error: "notSaved" };
  }
  if (result.ok) refresh();
  return result;
}

// An admin reveals it before everyone has rated, once there is a score.
export async function revealRatings(formData: FormData) {
  const admin = await requireAdmin();
  const club = await getClub();
  if (!admin || !club) return;
  const parsed = z.object({ bookId: idSchema }).safeParse(formValues(formData));
  if (!parsed.success) return;
  const { bookId } = parsed.data;
  await db.transaction(async (tx) => {
    const state = await ratingState(bookId, admin.id, club.timeZone, tx);
    if (!state || state.revealed || state.clubRatings === 0) return;
    await tx
      .update(books)
      .set({ ratingsRevealedAt: new Date() })
      .where(and(eq(books.id, bookId), isNull(books.ratingsRevealedAt)));
  });
  refresh();
}
