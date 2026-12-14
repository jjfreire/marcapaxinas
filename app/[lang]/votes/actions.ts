"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { books, limits, stamps, suggestions, votes } from "@/db/schema";
import { locales } from "@/i18n/config";
import { requireAdmin } from "@/lib/admin";
import { getCurrentMember } from "@/lib/auth";
import { newBookCloth } from "@/lib/cloth";
import { countMembers, getClub } from "@/lib/data";
import { fieldErrors, type FormState, formValues, idSchema, monthSchema, wallTimeSchema } from "@/lib/forms";
import { withinEditWindow } from "@/lib/discussion";
import {
  countSuggestions,
  getVoteRow,
  getVoteView,
  liveVoteForMonth,
  mayWithdraw,
  MIN_VOTE_MEMBERS,
  pickStamps,
  runoffOf,
  stampValues,
  votePhase,
} from "@/lib/votes";
import { wallToInstant } from "@/lib/zoned";
import { everyoneBut, notify, quietly } from "@/lib/notify";
import { runDue } from "@/lib/notify-due";
import { fieldLimits } from "@/lib/limits";

// Every action re-reads the session (and the admin role where it
// applies), the vote and its phase: the page only showing a form is no
// permission.

const voteId = idSchema;

const openSchema = z.object({
  lang: z.enum(locales),
  month: monthSchema,
  suggestUntil: wallTimeSchema,
  voteUntil: wallTimeSchema,
});

export type OpenVoteError = "alreadyOpen" | "forbidden" | "invalidForm" | "tooFewMembers";

export async function openVote(_prev: FormState<OpenVoteError>, formData: FormData): Promise<FormState<OpenVoteError>> {
  const admin = await requireAdmin();
  const club = await getClub();
  if (!admin || !club) return { error: "forbidden" };
  const parsed = openSchema.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { lang, month } = parsed.data;
  if ((await countMembers()) < MIN_VOTE_MEMBERS) return { error: "tooFewMembers" };

  const now = new Date();
  const suggestUntil = wallToInstant(parsed.data.suggestUntil, club.timeZone);
  const voteUntil = wallToInstant(parsed.data.voteUntil, club.timeZone);
  if (!suggestUntil || suggestUntil <= now) return { error: "invalidForm", fields: { suggestUntil: "invalid" } };
  if (!voteUntil || voteUntil <= suggestUntil) return { error: "invalidForm", fields: { voteUntil: "invalid" } };
  // libsql transactions take the write lock up front, so two admins
  // opening a vote for the same month at once can't both pass the check.
  const created = await db.transaction(async (tx) => {
    if (await liveVoteForMonth(month, now, tx)) return null;
    const [vote] = await tx
      .insert(votes)
      .values({ month, suggestUntil, voteUntil, createdBy: admin.id })
      .returning({ id: votes.id });
    return vote.id;
  });
  if (!created) return { error: "alreadyOpen" };
  await quietly(async () =>
    notify(await everyoneBut(admin.id), {
      kind: "voteOpened",
      params: { month, until: suggestUntil.toISOString(), zone: club.timeZone },
      href: `/votes/${created}`,
    }),
  );
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/votes/${created}`);
}

const suggestionSchema = z.object({
  voteId,
  title: z.string().min(1).max(fieldLimits.title),
  author: z.string().min(1).max(fieldLimits.author),
  length: z.coerce.number().int().min(1).max(fieldLimits.bookLength).optional(),
  reason: z.string().max(limits.suggestionReason).optional(),
  anonymous: z.literal("on").optional(),
});

type SuggestBookError = "alreadySuggested" | "callClosed" | "forbidden" | "invalidForm";

export async function suggestBook(_prev: FormState<SuggestBookError>, formData: FormData): Promise<FormState<SuggestBookError>> {
  const member = await getCurrentMember();
  const club = await getClub();
  if (!member || !club) return { error: "forbidden" };
  const parsed = suggestionSchema.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { voteId: id, title, author, reason, anonymous } = parsed.data;
  const length = club.anchorUnit === "percent" ? null : parsed.data.length;
  if (length === undefined) return { error: "invalidForm", fields: { length: "required" } };

  const vote = await getVoteRow(id);
  // A second round takes no new books (its call ends as it opens).
  if (!vote || vote.runoffOf || votePhase(vote, new Date(), 0) !== "call") return { error: "callClosed" };
  const inserted = await db
    .insert(suggestions)
    .values({
      voteId: id,
      memberId: member.id,
      title,
      author,
      anchorUnit: club.anchorUnit,
      length,
      reason,
      anonymous: anonymous === "on",
    })
    .onConflictDoNothing()
    .returning({ id: suggestions.id });
  if (inserted.length === 0) return { error: "alreadySuggested" };
  refresh();
  return { ok: true, nonce: Date.now() };
}

const fixSchema = z.object({
  suggestionId: idSchema,
  title: z.string().min(1).max(fieldLimits.title),
  author: z.string().min(1).max(fieldLimits.author),
});

type FixSuggestionError = "callClosed" | "editExpired" | "invalidForm" | "notAllowed" | "suggestionGone";

// Its author fixes a typo in the title or author, within the club's edit
// window and while the vote hasn't closed.
export async function fixSuggestion(_prev: FormState<FixSuggestionError>, formData: FormData): Promise<FormState<FixSuggestionError>> {
  const member = await getCurrentMember();
  const club = await getClub();
  if (!member || !club) return { error: "notAllowed" };
  const parsed = fixSchema.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { suggestionId, title, author } = parsed.data;

  const [row] = await db.select().from(suggestions).where(eq(suggestions.id, suggestionId));
  // Withdrawn (by its author on another device, or by an admin) while
  // this form was open: say so, not "only admins".
  if (!row) return { error: "suggestionGone" };
  if (row.memberId !== member.id) return { error: "notAllowed" };
  const now = new Date();
  if (!withinEditWindow(row.createdAt, club.editWindowMinutes, now)) return { error: "editExpired" };
  const vote = await getVoteRow(row.voteId);
  const phase = vote && votePhase(vote, now, await countSuggestions(row.voteId));
  // A second round's books stay as the first round voted them.
  if ((phase !== "call" && phase !== "voting") || vote?.runoffOf) return { error: "callClosed" };

  await db.update(suggestions).set({ title, author, editedAt: now }).where(eq(suggestions.id, suggestionId));
  refresh();
  return { ok: true, nonce: Date.now() };
}

// While the call is open: its author withdraws it (to put forward another
// one), or an admin does (a duplicate, a joke).
export async function withdrawSuggestion(formData: FormData) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = z.object({ suggestionId: idSchema }).safeParse(formValues(formData));
  if (!parsed.success) return;
  // Phase checked in the same write transaction as the delete: at the
  // deadline, a withdrawal can't remove a candidate someone just stamped.
  const done = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(suggestions).where(eq(suggestions.id, parsed.data.suggestionId));
    if (!row || !mayWithdraw(row.memberId === member.id, member.isAdmin)) return false;
    const [vote] = await tx.select().from(votes).where(eq(votes.id, row.voteId));
    if (!vote || vote.runoffOf || votePhase(vote, new Date(), 0) !== "call") return false;
    await tx.delete(suggestions).where(eq(suggestions.id, row.id));
    return true;
  });
  if (done) refresh();
}

const stampSchema = z.object({
  voteId,
  p3: idSchema.optional(),
  p2: idSchema.optional(),
  p1: idSchema.optional(),
});

type CastStampsError = "forbidden" | "invalidForm" | "notSaved" | "stampDifferent" | "stampNone" | "stampOwn" | "votingClosed";

// Replaces the member's stamps: at least one of the values the vote has
// (3-2-1, or fewer with few candidates), each on a different candidate of
// this vote, never your own suggestion (pickStamps).
export async function castStamps(_prev: FormState<CastStampsError>, formData: FormData): Promise<FormState<CastStampsError>> {
  const member = await getCurrentMember();
  if (!member) return { error: "forbidden" };
  const parsed = stampSchema.safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const id = parsed.data.voteId;

  // All inside one write transaction, phase included: a stamp can't land
  // after the deadline (or an admin closing it) has revealed the results.
  let result: FormState<CastStampsError>;
  try {
    result = await db.transaction(async (tx) => {
      const [vote] = await tx.select().from(votes).where(eq(votes.id, id));
      if (!vote) return { error: "forbidden" };
      const rows = await tx
        .select({ id: suggestions.id, memberId: suggestions.memberId })
        .from(suggestions)
        .where(eq(suggestions.voteId, id));
      if (votePhase(vote, new Date(), rows.length) !== "voting") return { error: "votingClosed" };
      const own = rows.find((r) => r.memberId === member.id)?.id ?? null;
      const pick = pickStamps(stampValues(rows.length), parsed.data, new Set(rows.map((r) => r.id)), own);
      if ("error" in pick) return { error: pick.error };
      const { picked } = pick;
      await tx.delete(stamps).where(and(eq(stamps.voteId, id), eq(stamps.memberId, member.id)));
      await tx
        .insert(stamps)
        .values(picked.map((p) => ({ voteId: id, memberId: member.id, suggestionId: p.suggestionId, points: p.points })));
      return { ok: true, nonce: Date.now() };
    });
  } catch {
    // Two submits racing each other (the other one's stamps stand), or
    // the database failing: nothing was saved.
    return { error: "notSaved" };
  }
  if (result.ok) refresh();
  return result;
}

// An admin ends the current phase now: the call (voting starts), or the
// voting (results are out).
export async function closePhase(formData: FormData) {
  if (!(await requireAdmin())) return;
  // The phase the admin meant to close, from the page they saw. Without it
  // a second tap closed the next phase too: after the call closed, the
  // confirm box stayed open with "close the voting" in the same place, and
  // a vote closed 3 seconds after its call, with no stamps (2026-12-13).
  const parsed = z.object({ voteId, phase: z.enum(["call", "voting"]) }).safeParse(formValues(formData));
  if (!parsed.success) return;
  const vote = await getVoteRow(parsed.data.voteId);
  if (!vote) return;
  const now = new Date();
  const phase = votePhase(vote, now, await countSuggestions(vote.id));
  // Already moved on (a second tap, a stale page, a retried request): the
  // page just shows where it is now.
  if (phase !== parsed.data.phase) {
    refresh();
    return;
  }
  if (phase === "call") {
    await db
      .update(votes)
      .set({ suggestUntil: now })
      .where(and(eq(votes.id, vote.id), isNull(votes.confirmedAt), gt(votes.suggestUntil, now)));
  } else {
    await db
      .update(votes)
      .set({ voteUntil: now })
      .where(and(eq(votes.id, vote.id), isNull(votes.confirmedAt), gt(votes.voteUntil, now)));
  }
  // Voting started, or results out: tell the club now.
  await quietly(() => runDue(new Date(), { force: true }));
  refresh();
}

export async function cancelVote(formData: FormData) {
  if (!(await requireAdmin())) return;
  const parsed = z.object({ voteId, lang: z.enum(locales) }).safeParse(formValues(formData));
  if (!parsed.success) return;
  // A first round handed to a second one isn't cancelled: the second is.
  // Checked in the write lock, against an admin opening one meanwhile.
  await db.transaction(async (tx) => {
    if (await runoffOf(parsed.data.voteId, tx)) return;
    await tx
      .update(votes)
      .set({ cancelledAt: new Date() })
      .where(and(eq(votes.id, parsed.data.voteId), isNull(votes.confirmedAt), isNull(votes.cancelledAt)));
  });
  revalidatePath(`/${parsed.data.lang}`, "layout");
  // Votes hang from Club: back there (2026-11-30).
  redirect(`/${parsed.data.lang}/club`);
}

type ConfirmWinnerError = "forbidden" | "invalidForm" | "missingLength" | "notWinner";

// Once it has closed, an admin confirms the winner: one of the candidates
// with the most points (breaking a tie), or the only one. It becomes the
// month's book, picked by whoever suggested it.
export async function confirmWinner(_prev: FormState<ConfirmWinnerError>, formData: FormData): Promise<FormState<ConfirmWinnerError>> {
  const admin = await requireAdmin();
  const club = await getClub();
  if (!admin || !club) return { error: "forbidden" };
  const parsed = z.object({ voteId, suggestionId: idSchema, lang: z.enum(locales) }).safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { lang } = parsed.data;
  const vote = await getVoteRow(parsed.data.voteId);
  if (!vote) return { error: "forbidden" };
  const view = await getVoteView(vote, admin.id, new Date());
  if (view.phase !== "closed" || view.runoff || !view.winners.includes(parsed.data.suggestionId)) {
    return { error: "notWinner" };
  }
  const [winner] = await db.select().from(suggestions).where(eq(suggestions.id, parsed.data.suggestionId));
  // The unit the club had when it was suggested, even if it changed since:
  // each book keeps its own.
  const length = winner.anchorUnit === "percent" ? 100 : winner.length;
  if (!length) return { error: "missingLength" };

  const bookId = await db.transaction(async (tx) => {
    // Not once a second round took over (opened by another admin meanwhile).
    if (await runoffOf(vote.id, tx)) return null;
    // Only one confirmation wins if two admins tap at once.
    const claimed = await tx
      .update(votes)
      .set({ confirmedAt: new Date() })
      .where(and(eq(votes.id, vote.id), isNull(votes.confirmedAt), isNull(votes.cancelledAt)))
      .returning({ id: votes.id });
    if (claimed.length === 0) return null;
    const id = crypto.randomUUID();
    const [book] = await tx
      .insert(books)
      .values({
        id,
        cloth: await newBookCloth(tx, id, vote.month),
        title: winner.title,
        author: winner.author,
        month: vote.month,
        pickedBy: winner.memberId,
        createdBy: admin.id,
        anchorUnit: winner.anchorUnit,
        length,
      })
      .returning({ id: books.id });
    await tx.update(votes).set({ bookId: book.id }).where(eq(votes.id, vote.id));
    return book.id;
  });
  if (!bookId) return { error: "notWinner" };
  await quietly(async () =>
    notify(await everyoneBut(admin.id), {
      kind: "winnerConfirmed",
      params: { title: winner.title, month: vote.month },
      href: `/books/${bookId}`,
    }),
  );
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/books/${bookId}`);
}

export type OpenRunoffError = "forbidden" | "invalidForm" | "notTied";

// Instead of picking among books still tied after the tiebreaks, an
// admin opens a second round among them (2026-12-13): a new vote for the
// same month, voting from now until the given day and time in the
// club's zone, with copies of the tied suggestions (names shown: the
// first round has revealed them). Everyone hears that voting started.
export async function openRunoff(_prev: FormState<OpenRunoffError>, formData: FormData): Promise<FormState<OpenRunoffError>> {
  const admin = await requireAdmin();
  const club = await getClub();
  if (!admin || !club) return { error: "forbidden" };
  const parsed = z
    .object({ voteId, lang: z.enum(locales), voteUntil: wallTimeSchema })
    .safeParse(formValues(formData));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { lang } = parsed.data;
  const vote = await getVoteRow(parsed.data.voteId);
  if (!vote) return { error: "forbidden" };
  // A tie in a second round goes to the admin: no third (2026-12-15).
  if (vote.runoffOf) return { error: "notTied" };
  const now = new Date();
  const voteUntil = wallToInstant(parsed.data.voteUntil, club.timeZone);
  if (!voteUntil || voteUntil <= now) return { error: "invalidForm", fields: { voteUntil: "invalid" } };
  const view = await getVoteView(vote, admin.id, now);
  if (view.phase !== "closed" || view.winners.length < 2) return { error: "notTied" };
  const tied = new Set(view.winners);

  const created = await db.transaction(async (tx) => {
    // Checked again inside the write lock: another admin may have
    // confirmed a winner or opened a second round meanwhile.
    const [fresh] = await tx.select().from(votes).where(eq(votes.id, vote.id));
    if (!fresh || fresh.confirmedAt || fresh.cancelledAt) return null;
    if (await runoffOf(vote.id, tx)) return null;
    const [runoff] = await tx
      .insert(votes)
      .values({ month: vote.month, suggestUntil: now, voteUntil, createdBy: admin.id, runoffOf: vote.id })
      .returning({ id: votes.id });
    const rows = await tx.select().from(suggestions).where(eq(suggestions.voteId, vote.id));
    const copies = rows
      .filter((r) => tied.has(r.id))
      .map((r) => ({
        voteId: runoff.id,
        memberId: r.memberId,
        title: r.title,
        author: r.author,
        anchorUnit: r.anchorUnit,
        length: r.length,
        reason: r.reason,
        anonymous: false,
        // In the order they were put forward, as in the first round.
        createdAt: r.createdAt,
      }));
    await tx.insert(suggestions).values(copies);
    return runoff.id;
  });
  if (!created) return { error: "notTied" };
  // Voting started: tell the club now (the clock run sends it once).
  await quietly(() => runDue(new Date(), { force: true }));
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/votes/${created}`);
}
