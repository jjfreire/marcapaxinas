import { and, gt, gte, lte, type SQL } from "drizzle-orm";

// The spoiler rule (PLAN.md, Principles; docs/spoilers.svg), in one place.
// Everything a member writes is anchored to a position in the book (a
// chapter, a page or a %), and a viewer sees it once their progress has
// reached it: `position <= progress`, filtered in the query, so nothing
// past it ever leaves the server. Every query and check that applies the
// rule goes through these, so it reads the same everywhere and a change
// to it is made here.

type Column = Parameters<typeof lte>[0];

// Visible to a viewer at `progress`.
export const visibleAt = (position: Column, progress: number): SQL => lte(position, progress);

// Still ahead of a viewer at `progress`: counted ("2 notes ahead"), never
// shown.
export const aheadOf = (position: Column, progress: number): SQL => gt(position, progress);

// What moving from `from` to `to` made visible (the unlock notice):
// `from < position <= to`, the rule's own boundary.
export const unlockedBetween = (position: Column, from: number, to: number): SQL =>
  and(gt(position, from), lte(position, to)) as SQL;

// Readers whose progress has reached `position`: who may hear about
// something written there.
export const reachedBy = (progress: Column, position: number): SQL => gte(progress, position);

// The same rule for a row already read (a parent note, a character).
export const canSee = (position: number, progress: number): boolean => position <= progress;

// Final reflections are about the whole book: visible only at its end.
export const atEnd = (progress: number, length: number): boolean => progress >= length;

// How far a viewer sees: their progress, or the whole book when they
// chose to see it with spoilers (peeking), which is the same filter as
// having finished it, so every query keeps its rule unchanged.
export const effectiveProgress = (book: { length: number }, reading: { position: number; peeking: boolean }): number =>
  reading.peeking ? book.length : reading.position;
