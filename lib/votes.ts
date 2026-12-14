import "server-only";

import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import { type Db, db } from "@/db";
import { books, members, stamps, suggestions, votes } from "@/db/schema";

// M5 votes (PLAN.md, decided 2026-11-25 and 2026-11-27). What stays
// hidden is decided here, on the server: an anonymous suggestion's author
// and everyone else's stamps never leave it before the vote closes.

export type Vote = typeof votes.$inferSelect;

// "call": members put forward their book; "voting": 3-2-1 stamps;
// "closed": results are out, waiting for an admin to confirm the winner;
// "done": confirmed; "cancelled". With fewer than two candidates there is
// nothing to vote, so the call goes straight to "closed".
export type Phase = "call" | "voting" | "closed" | "done" | "cancelled";

// A vote needs at least this many members (decided 2026-11-25): opening
// one, the Club screen's button and the new vote's page all check it.
export const MIN_VOTE_MEMBERS = 3;

// A suggestion is withdrawn, while the call is open, by its author or an
// admin (a duplicate, a joke): the vote's page and the action agree.
export const mayWithdraw = (mine: boolean, isAdmin: boolean) => mine || isAdmin;

export function votePhase(vote: Vote, now: Date, candidates: number): Phase {
  if (vote.cancelledAt) return "cancelled";
  if (vote.confirmedAt) return "done";
  if (now < vote.suggestUntil) return "call";
  if (now < vote.voteUntil && candidates >= 2) return "voting";
  return "closed";
}

// The stamps each member places: one fewer than there are candidates, at
// most three (2 candidates: [1]; 3: [2, 1]; 4 or more: [3, 2, 1]).
export function stampValues(candidates: number): number[] {
  const n = Math.max(0, Math.min(3, candidates - 1));
  return Array.from({ length: n }, (_, i) => n - i);
}

// The stamps a member puts down, from the form: any of the vote's values
// (at least one; the rest can stay unplaced, 2026-12-13), each on a
// different candidate of this vote, never on their own suggestion
// (2026-12-13).
export function pickStamps(
  values: number[],
  form: Partial<Record<"p1" | "p2" | "p3", string>>,
  candidates: Set<string>,
  own: string | null,
):
  | { error: "stampNone" | "invalidForm" | "stampDifferent" | "stampOwn" }
  | { picked: { points: number; suggestionId: string }[] } {
  const picked = values.flatMap((points) => {
    const suggestionId = form[`p${points}` as "p1" | "p2" | "p3"];
    return suggestionId ? [{ points, suggestionId }] : [];
  });
  if (picked.length === 0) return { error: "stampNone" };
  if (picked.some((p) => !candidates.has(p.suggestionId))) return { error: "invalidForm" };
  if (picked.some((p) => p.suggestionId === own)) return { error: "stampOwn" };
  if (new Set(picked.map((p) => p.suggestionId)).size !== picked.length) return { error: "stampDifferent" };
  return { picked };
}

export async function getVoteRow(id: string): Promise<Vote | null> {
  const [vote] = await db.select().from(votes).where(eq(votes.id, id));
  return vote ?? null;
}

export async function countSuggestions(voteId: string) {
  return db.$count(suggestions, eq(suggestions.voteId, voteId));
}

// The second round of a vote (2026-12-13), if one is running or done:
// the latest one not cancelled. A cancelled one gives the tie back to
// the first round.
export async function runoffOf(voteId: string, tx: Db = db): Promise<string | null> {
  const [row] = await tx
    .select({ id: votes.id })
    .from(votes)
    .where(and(eq(votes.runoffOf, voteId), isNull(votes.cancelledAt)))
    .orderBy(desc(votes.createdAt))
    .limit(1);
  return row?.id ?? null;
}

// A vote still running or waiting for its winner: not cancelled, not
// confirmed, not handed to a second round, and either before its voting
// deadline or with candidates to confirm. At most one per month
// (openVote checks it).
export async function listLiveVotes(now: Date, tx: Db = db) {
  const rows = await tx
    .select()
    .from(votes)
    .where(and(isNull(votes.cancelledAt), isNull(votes.confirmedAt)))
    .orderBy(asc(votes.month), asc(votes.createdAt));
  const handedOn = new Set(
    (
      await tx
        .select({ of: votes.runoffOf })
        .from(votes)
        .where(and(isNull(votes.cancelledAt), isNotNull(votes.runoffOf)))
    ).map((r) => r.of),
  );
  const counts = await countByVote(rows.map((v) => v.id), tx);
  return rows
    .filter((vote) => !handedOn.has(vote.id))
    .map((vote) => ({ vote, candidates: counts.get(vote.id) ?? 0 }))
    .filter(({ vote, candidates }) => now < vote.voteUntil || candidates > 0)
    .map(({ vote, candidates }) => ({ vote, candidates, phase: votePhase(vote, now, candidates) }));
}

// Votes that are over, newest month first, for the Club screen: the ones
// whose winner was confirmed (with the book it became) and the ones that
// ended with nobody suggesting a book. Cancelled ones are left out (they
// never chose anything), and so are confirmed ones whose book was deleted
// since: there's no winner left to name.
export async function listPastVotes(now: Date) {
  const rows = await db
    .select({ vote: votes, title: books.title })
    .from(votes)
    .leftJoin(books, eq(books.id, votes.bookId))
    .where(isNull(votes.cancelledAt))
    .orderBy(desc(votes.month), desc(votes.createdAt));
  const open = rows.filter(({ vote }) => !vote.confirmedAt);
  const counts = await countByVote(open.map(({ vote }) => vote.id), db);
  return rows
    .filter(({ vote, title }) => (vote.confirmedAt ? title !== null : now >= vote.voteUntil && !counts.get(vote.id)))
    .map(({ vote, title }) => ({ id: vote.id, month: vote.month, winner: vote.confirmedAt ? title : null }));
}

async function countByVote(ids: string[], tx: Db) {
  const counts = new Map<string, number>();
  if (ids.length === 0) return counts;
  const rows = await tx.select({ voteId: suggestions.voteId }).from(suggestions).where(inArray(suggestions.voteId, ids));
  for (const r of rows) counts.set(r.voteId, (counts.get(r.voteId) ?? 0) + 1);
  return counts;
}

export async function liveVoteForMonth(month: string, now: Date, tx: Db = db) {
  return (await listLiveVotes(now, tx)).find(({ vote }) => vote.month === month) ?? null;
}

export type Candidate = {
  id: string;
  title: string;
  author: string;
  length: number | null;
  reason: string | null;
  anonymous: boolean;
  mine: boolean;
  createdAt: Date;
  // Its author fixed the title or author after suggesting it.
  edited: boolean;
  // Null while the author is hidden (anonymous, before the vote closes).
  by: { id: string; name: string; avatar: string | null } | null;
  // Only once the vote has closed: the points and who stamped it.
  points: number | null;
  stampedBy: { memberId: string; name: string; avatar: string | null; points: number }[];
};

// The results' order and who wins (2026-12-13, with the maintainer): the
// most points; a tie on points goes to the one more people stamped, then
// to the one with more of the highest stamp (the 3s); still tied, they
// are all `winners` and an admin picks. `tiebreak` says which rule
// decided, if one had to.
export type Tally = { id: string; points: number; stamps: number; topStamps: number; createdAt: Date };

export function rank(tallies: Tally[]): {
  order: string[];
  winners: string[];
  tiebreak: "stamps" | "topStamps" | null;
} {
  const sorted = [...tallies].sort(
    (a, b) =>
      b.points - a.points ||
      b.stamps - a.stamps ||
      b.topStamps - a.topStamps ||
      +a.createdAt - +b.createdAt ||
      // Same second (a second round's copies): any fixed order.
      a.id.localeCompare(b.id),
  );
  const order = sorted.map((t) => t.id);
  if (sorted.length === 0) return { order, winners: [], tiebreak: null };
  const best = sorted[0];
  const onPoints = sorted.filter((t) => t.points === best.points);
  if (onPoints.length === 1) return { order, winners: [best.id], tiebreak: null };
  const onStamps = onPoints.filter((t) => t.stamps === best.stamps);
  if (onStamps.length === 1) return { order, winners: [best.id], tiebreak: "stamps" };
  const onTop = onStamps.filter((t) => t.topStamps === best.topStamps);
  if (onTop.length === 1) return { order, winners: [best.id], tiebreak: "topStamps" };
  return { order, winners: onTop.map((t) => t.id), tiebreak: null };
}

// Everything the vote's page shows to `viewerId`, already filtered.
export async function getVoteView(vote: Vote, viewerId: string, now: Date) {
  const rows = await db
    .select({
      id: suggestions.id,
      memberId: suggestions.memberId,
      title: suggestions.title,
      author: suggestions.author,
      length: suggestions.length,
      reason: suggestions.reason,
      anonymous: suggestions.anonymous,
      createdAt: suggestions.createdAt,
      editedAt: suggestions.editedAt,
      name: members.name,
      avatar: members.avatar,
    })
    .from(suggestions)
    .innerJoin(members, eq(members.id, suggestions.memberId))
    .where(eq(suggestions.voteId, vote.id))
    .orderBy(asc(suggestions.createdAt), asc(suggestions.id));

  const phase = votePhase(vote, now, rows.length);
  const revealed = phase === "closed" || phase === "done";

  // Before it closes, only the viewer's own stamps are read at all.
  const stampRows = await db
    .select({
      suggestionId: stamps.suggestionId,
      memberId: stamps.memberId,
      points: stamps.points,
      name: members.name,
      avatar: members.avatar,
    })
    .from(stamps)
    .innerJoin(members, eq(members.id, stamps.memberId))
    .where(revealed ? eq(stamps.voteId, vote.id) : and(eq(stamps.voteId, vote.id), eq(stamps.memberId, viewerId)))
    .orderBy(desc(stamps.points), asc(members.name));

  const candidates: Candidate[] = rows.map((r) => {
    const mine = r.memberId === viewerId;
    const stampedBy = revealed ? stampRows.filter((s) => s.suggestionId === r.id) : [];
    return {
      id: r.id,
      title: r.title,
      author: r.author,
      length: r.length,
      reason: r.reason,
      anonymous: r.anonymous,
      mine,
      createdAt: r.createdAt,
      edited: r.editedAt !== null,
      by: !r.anonymous || revealed || mine ? { id: r.memberId, name: r.name, avatar: r.avatar } : null,
      points: revealed ? stampedBy.reduce((sum, s) => sum + s.points, 0) : null,
      stampedBy: stampedBy.map(({ memberId, name, avatar, points }) => ({ memberId, name, avatar, points })),
    };
  });

  const values = stampValues(rows.length);
  // Who an admin may confirm: the winner, or the candidates still tied
  // after the tiebreaks (theirs to break), or the only one.
  const ranking = revealed
    ? rank(
        candidates.map((c) => ({
          id: c.id,
          points: c.points ?? 0,
          stamps: c.stampedBy.length,
          topStamps: c.stampedBy.filter((s) => s.points === values[0]).length,
          createdAt: c.createdAt,
        })),
      )
    : null;
  if (ranking) candidates.sort((a, b) => ranking.order.indexOf(a.id) - ranking.order.indexOf(b.id));
  const winners = ranking?.winners ?? [];
  const tiebreak = ranking?.tiebreak ?? null;
  const myStamps = new Map(
    stampRows.filter((s) => s.memberId === viewerId).map((s) => [s.points, s.suggestionId] as const),
  );
  const voters = revealed ? new Set(stampRows.map((s) => s.memberId)).size : null;
  // While voting, how many of the club have voted, for everyone
  // (2026-12-13): a count only, never who or what.
  const turnout = phase === "voting" ? await countTurnout(vote.id) : null;

  // Closed and handed to a second round: its id (the page links to it,
  // and nobody confirms a winner here any more).
  const runoff = revealed ? await runoffOf(vote.id) : null;

  return { phase, candidates, winners, tiebreak, runoff, myStamps, voters, turnout, values };
}

// Members still in the club who have voted, of all of them.
async function countTurnout(voteId: string) {
  const [voted, of] = [
    await db
      .selectDistinct({ memberId: stamps.memberId })
      .from(stamps)
      .innerJoin(members, eq(members.id, stamps.memberId))
      .where(and(eq(stamps.voteId, voteId), isNull(members.removedAt))),
    await db.$count(members, isNull(members.removedAt)),
  ];
  return { voted: voted.length, of };
}
