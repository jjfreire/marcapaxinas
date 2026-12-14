import "server-only";

import { and, eq, isNull, like, lt, lte, sql } from "drizzle-orm";

import { db, foreignKeysOn } from "@/db";
import {
  books,
  characters,
  characterTakes,
  members,
  notes,
  notificationEvents,
  notifications,
  progress,
  quotes,
  reflections,
  stamps,
  suggestions,
} from "@/db/schema";
import { purgeLoginLinks } from "@/lib/auth";
import { getClub } from "@/lib/data";
import { revealDue } from "@/lib/rating-reveal";
import { ratingDeadline } from "@/lib/club-reading";
import { everyoneBut, notify, notifyOrThrow, readersOf } from "@/lib/notify";
import { waitingRaters } from "@/lib/ratings";
import { listLiveVotes } from "@/lib/votes";
import { instantToWall } from "@/lib/zoned";
import { atEnd, visibleAt } from "@/lib/spoilers";

// Notifications that come from the clock, not from someone doing
// something (PLAN.md, 2026-11-27): a vote moving to voting or to its
// results, and the daily reminders, from about 10:00 club time. Runs
// after responses (memberPage), from the daily cron (Vercel) and a timer
// (Docker); every send is claimed or deduplicated, so running it often is
// harmless.

const DAY = 24 * 3600 * 1000;
const REMINDER_HOUR = 10;
let lastRun = 0;

// For callers that can't wait for it (the timer, after a response): a
// failure is logged, and the next run retries what wasn't claimed.
export function runDueLogged(now = new Date(), options: { force?: boolean } = {}) {
  return runDue(now, options).catch((error) => console.error("clock run failed", error));
}

export async function runDue(now = new Date(), { force = false } = {}) {
  // At most once a minute per server process, unless forced (cron).
  if (!force && now.getTime() - lastRun < 60_000) return;
  lastRun = now.getTime();
  const row = await getClub();
  if (!row) return;
  await phaseEvents(now, row.timeZone);
  // Blind ratings whose deadline passed (the meetup, or the end of the
  // next month), at any hour.
  await revealDue(now);
  const wall = instantToWall(now, row.timeZone);
  if (Number(wall.slice(11, 13)) >= REMINDER_HOUR) await dailyReminders(now, row.timeZone, wall.slice(0, 10));
}

// Inserting the key claims the event: only the first run sends it. If
// sending fails, the claim is dropped so a later run tries again (the
// rows already stored keep their place; a collapse or a repeat is the
// worst case).
async function claim(key: string) {
  const claimed = await db.insert(notificationEvents).values({ key }).onConflictDoNothing().returning();
  return claimed.length > 0;
}

async function unclaim(key: string) {
  await db.delete(notificationEvents).where(eq(notificationEvents.key, key));
}

async function once(key: string, send: () => Promise<string[]>) {
  if (!(await claim(key))) return;
  try {
    await send();
  } catch (error) {
    await unclaim(key);
    throw error;
  }
}

async function phaseEvents(now: Date, zone: string) {
  for (const { vote, phase, candidates } of await listLiveVotes(now)) {
    if (phase === "voting") {
      await once(`votingStarted:${vote.id}`, async () =>
        notifyOrThrow(await everyoneBut(null), {
          kind: "votingStarted",
          // A second round says so (2026-12-13).
          params: { month: vote.month, until: vote.voteUntil.toISOString(), zone, runoff: vote.runoffOf ? 1 : null },
          href: `/votes/${vote.id}`,
        }),
      );
    }
    if (phase === "closed" && candidates >= 2) {
      await once(`voteResults:${vote.id}`, async () =>
        notifyOrThrow(await everyoneBut(null), {
          kind: "voteResults",
          params: { month: vote.month },
          href: `/votes/${vote.id}`,
        }),
      );
    }
  }
}

async function dailyReminders(now: Date, zone: string, today: string) {
  if ((await db.$count(notificationEvents, eq(notificationEvents.key, `daily:${today}`))) > 0) return;
  const tomorrow = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10) + 1))
    .toISOString()
    .slice(0, 10);
  // Weekly reminders repeat at most once per 7-day window.
  const week = Math.floor(now.getTime() / (7 * DAY));

  // The meetup is today.
  for (const book of await db.select().from(books).where(like(books.meetingAt, `${today}T%`))) {
    await notify(await readersOf(book.id, []), {
      kind: "meetupToday",
      params: { title: book.title, at: book.meetingAt, place: book.meetingPlace },
      href: `/books/${book.id}`,
      dedupeKey: `meetupToday:${book.id}:${today}`,
    });
  }

  // A vote's deadline is tomorrow: to whoever hasn't suggested or voted.
  for (const { vote, phase } of await listLiveVotes(now)) {
    if (phase === "call" && instantToWall(vote.suggestUntil, zone).startsWith(tomorrow)) {
      const done = await db.select({ id: suggestions.memberId }).from(suggestions).where(eq(suggestions.voteId, vote.id));
      const to = (await everyoneBut(null)).filter((id) => !done.some((d) => d.id === id));
      await notify(to, {
        kind: "suggestTomorrow",
        params: { month: vote.month },
        href: `/votes/${vote.id}`,
        dedupeKey: `suggestTomorrow:${vote.id}`,
      });
    }
    if (phase === "voting" && instantToWall(vote.voteUntil, zone).startsWith(tomorrow)) {
      const done = await db.select({ id: stamps.memberId }).from(stamps).where(eq(stamps.voteId, vote.id));
      const to = (await everyoneBut(null)).filter((id) => !done.some((d) => d.id === id));
      await notify(to, {
        kind: "voteTomorrow",
        params: { month: vote.month },
        href: `/votes/${vote.id}`,
        dedupeKey: `voteTomorrow:${vote.id}`,
      });
    }
  }

  // A week without marking progress on a book I'm reading (this month's
  // or earlier, not finished).
  const month = today.slice(0, 7);
  const stale = await db
    .select({ memberId: progress.memberId, bookId: books.id, title: books.title })
    .from(progress)
    .innerJoin(books, eq(books.id, progress.bookId))
    .innerJoin(members, and(eq(members.id, progress.memberId), isNull(members.removedAt)))
    .where(
      and(
        isNull(progress.leftAt),
        lt(progress.position, books.length),
        lt(progress.updatedAt, new Date(now.getTime() - 7 * DAY)),
        lte(books.month, month),
      ),
    );
  for (const s of stale) {
    await notify([s.memberId], {
      kind: "progressStale",
      params: { title: s.title },
      href: `/books/${s.bookId}`,
      dedupeKey: `progressStale:${s.bookId}:${week}`,
    });
  }

  // A week with nothing new in this month's book (added over a week ago),
  // for each reader by what they can see: something written past their
  // progress doesn't count, or its absence from this notice would hint
  // at it. What they wrote themselves counts (if you wrote, the club
  // isn't quiet), and so do final reflections, only for readers at the
  // end, who can read them (2026-12-09).
  const since = new Date(now.getTime() - 7 * DAY);
  // In seconds, as the columns store it: a Date in raw SQL binds as
  // milliseconds, which no created_at ever passes, so every week looked
  // quiet (seen 2026-12-03).
  const sinceS = Math.floor(since.getTime() / 1000);
  for (const book of await db
    .select()
    .from(books)
    .where(and(eq(books.month, month), lt(books.createdAt, since)))) {
    const readers = await db
      .select({ id: progress.memberId, position: progress.position })
      .from(progress)
      .where(and(eq(progress.bookId, book.id), isNull(progress.leftAt)));
    for (const reader of readers) {
      const upTo = reader.position;
      const recent = await db.get<{ n: number }>(sql`
        SELECT
          (SELECT count(*) FROM ${notes} WHERE ${notes.bookId} = ${book.id} AND ${notes.deletedAt} IS NULL
            AND ${visibleAt(notes.position, upTo)} AND ${notes.createdAt} > ${sinceS}) +
          (SELECT count(*) FROM ${characters} WHERE ${characters.bookId} = ${book.id}
            AND ${visibleAt(characters.position, upTo)} AND ${characters.createdAt} > ${sinceS}) +
          (SELECT count(*) FROM ${characterTakes} JOIN ${characters} ON ${characters.id} = ${characterTakes.characterId}
            WHERE ${characters.bookId} = ${book.id} AND ${visibleAt(characters.position, upTo)}
            AND ${visibleAt(characterTakes.position, upTo)} AND ${characterTakes.createdAt} > ${sinceS}) +
          (SELECT count(*) FROM ${quotes} WHERE ${quotes.bookId} = ${book.id}
            AND ${visibleAt(quotes.position, upTo)} AND ${quotes.createdAt} > ${sinceS}) +
          (SELECT count(*) FROM ${reflections} WHERE ${reflections.bookId} = ${book.id}
            AND ${atEnd(upTo, book.length) ? sql`1` : sql`0`} AND ${reflections.createdAt} > ${sinceS}) AS n`);
      if (Number(recent?.n ?? 0) > 0) continue;
      await notify([reader.id], {
        kind: "clubQuiet",
        params: { title: book.title },
        href: `/books/${book.id}`,
        dedupeKey: `clubQuiet:${book.id}:${week}`,
      });
    }
  }

  // Reminders to rate (decided 2026-12-02), only to club raters who
  // finished and haven't rated, before the reveal: three days after
  // finishing, and the day before the deadline. Each once per member and
  // book; on the deadline's eve only that one. The title only.
  const unrevealed = await db
    .select({ id: books.id, title: books.title, month: books.month, meetingAt: books.meetingAt })
    .from(books)
    .where(and(isNull(books.ratingsRevealedAt), lte(books.month, month)));
  const waiting = await waitingRaters(
    unrevealed.map((b) => b.id),
    zone,
    now,
  );
  for (const book of unrevealed) {
    const deadline = ratingDeadline(book, zone);
    if (deadline.at <= now) continue;
    const eve = deadline.day === tomorrow;
    for (const w of waiting.get(book.id) ?? []) {
      if (eve) {
        await notify([w.memberId], {
          kind: "rateTomorrow",
          params: { title: book.title },
          href: `/books/${book.id}#rating`,
          dedupeKey: `rateTomorrow:${book.id}`,
        });
      } else if (w.finishedAt && w.finishedAt.getTime() <= now.getTime() - 3 * DAY) {
        await notify([w.memberId], {
          kind: "rateFinished",
          params: { title: book.title },
          href: `/books/${book.id}#rating`,
          dedupeKey: `rateFinished:${book.id}`,
        });
      }
    }
  }

  await purgeLoginLinks(now);
  if (!(await foreignKeysOn())) {
    console.error("PRAGMA foreign_keys is off: deleting a book or a character would leave its rows behind (docs/deploy.md)");
  }
  // Kept 30 days; reminders' claims a year, longer than any stays due.
  // The once-only events' claims stay: a closed vote nobody confirmed is
  // still live, and would announce its results again.
  await db.delete(notifications).where(lt(notifications.updatedAt, new Date(now.getTime() - 30 * DAY)));
  await db
    .delete(notificationEvents)
    .where(and(like(notificationEvents.key, "remind:%"), lt(notificationEvents.createdAt, new Date(now.getTime() - 365 * DAY))));
  await claim(`daily:${today}`);
}
