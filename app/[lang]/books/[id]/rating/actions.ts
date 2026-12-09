"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { books, ratings } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";
import { getCurrentMember } from "@/lib/auth";
import { getClub } from "@/lib/data";
import { idSchema } from "@/lib/discussion-actions";
import { type FormState, formValues } from "@/lib/forms";

import { hideRatings, notifyRevealed, revealIfReady } from "@/lib/rating-reveal";
import { ratingState } from "@/lib/rating-state";

// Every action re-reads the session (and the admin role for the reveal)
// and decides the phase inside one write transaction (libsql's are BEGIN
// IMMEDIATE): a blind score can't land after the reveal, nor join the
// scores due at a passed deadline, and the last club rater's score (or
// the first one after the deadline) reveals the rating in the same
// transaction.

const rateSchema = z.object({ bookId: idSchema, score: z.coerce.number().int().min(1).max(10) });

type RateBookError = "invalidForm" | "notAllowed" | "notSaved" | "revealed";

export async function rateBook(_prev: FormState<RateBookError>, formData: FormData): Promise<FormState<RateBookError>> {
  const member = await getCurrentMember();
  const club = await getClub();
  if (!member || !club) return { error: "notAllowed" };
  const parsed = rateSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { bookId, score } = parsed.data;

  let result: FormState<RateBookError> & { revealed?: boolean };
  try {
    result = await db.transaction(async (tx) => {
      const now = new Date();
      // The deadline may have passed since the form showed: the scores
      // already in are revealed first, and this one can't join them.
      if (await revealIfReady(tx, bookId, club.timeZone, now)) return { error: "revealed", revealed: true };
      const state = await ratingState(bookId, member.id, club.timeZone, now, tx);
      if (!state || !state.canRate) return { error: state?.revealed ? "revealed" : "notAllowed" };
      const later = state.canRate === "later";
      await tx
        .insert(ratings)
        .values({ memberId: member.id, bookId, score, later })
        .onConflictDoUpdate({ target: [ratings.memberId, ratings.bookId], set: { score, later } });
      // The last club rater's score reveals it, and so does the first one
      // after the deadline.
      const revealed = !later && (await revealIfReady(tx, bookId, club.timeZone, now));
      return { ok: true, nonce: Date.now(), revealed };
    });
  } catch {
    return { error: "notSaved" };
  }
  // Everyone reading it hears, the last rater included.
  if (result.revealed) await notifyRevealed(bookId, null);
  if (result.ok || result.revealed) refresh();
  return { ok: result.ok, nonce: result.nonce, error: result.error };
}

// An admin reveals it before everyone has rated, once there is a score.
export async function revealRatings(formData: FormData) {
  const admin = await requireAdmin();
  const club = await getClub();
  if (!admin || !club) return;
  const parsed = z.object({ bookId: idSchema }).safeParse(formValues(formData));
  if (!parsed.success) return;
  const { bookId } = parsed.data;
  const revealed = await db.transaction(async (tx) => {
    const state = await ratingState(bookId, admin.id, club.timeZone, new Date(), tx);
    if (!state || state.revealed || state.clubRatings === 0) return false;
    const done = await tx
      .update(books)
      .set({ ratingsRevealedAt: new Date(), ratingsRevealCause: "admin" })
      .where(and(eq(books.id, bookId), isNull(books.ratingsRevealedAt)))
      .returning({ id: books.id });
    return done.length > 0;
  });
  if (revealed) await notifyRevealed(bookId, admin.id);
  // Shelf, list and home show the rating too: drop their copies, also the
  // ones Next keeps for pages just left.
  revalidatePath("/[lang]", "layout");
  refresh();
}

// An admin makes a revealed rating blind again (decided 2026-12-02), when
// it would stay blind: someone is still to rate and the deadline is ahead
// (`canHide`). No notification; it reveals again by the usual rules.
export async function hideRatingsAgain(formData: FormData) {
  const admin = await requireAdmin();
  const club = await getClub();
  if (!admin || !club) return;
  const parsed = z.object({ bookId: idSchema }).safeParse(formValues(formData));
  if (!parsed.success) return;
  const { bookId } = parsed.data;
  await db.transaction(async (tx) => {
    const state = await ratingState(bookId, admin.id, club.timeZone, new Date(), tx);
    if (!state?.canHide) return false;
    return hideRatings(tx, bookId, club.timeZone);
  });
  // The shelf's bar, the card and the list must not keep a revealed copy.
  revalidatePath("/[lang]", "layout");
  refresh();
}
