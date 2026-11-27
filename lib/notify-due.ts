import "server-only";

import { and, eq, isNull, like, lt, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  books,
  characters,
  characterTakes,
  club,
  members,
  notes,
  notificationEvents,
  notifications,
  progress,
  quotes,
  stamps,
  suggestions,
} from "@/db/schema";
import { everyoneBut, notify, notifyOrThrow, readersOf } from "@/lib/notify";
import { listLiveVotes } from "@/lib/votes";
import { instantToWall } from "@/lib/zoned";

// Notifications that come from the clock, not from someone doing
// something (PLAN.md, 2026-11-27): a vote moving to voting or to its
// results, and the daily reminders, from about 10:00 club time. Runs
// after responses (memberPage), from the daily cron (Vercel) and a timer
// (Docker); every send is claimed or deduplicated, so running it often is
// harmless.

const DAY = 24 * 3600 * 1000;
const REMINDER_HOUR = 10;
let lastRun = 0;

export async function runDue(now = new Date(), { force = false } = {}) {
  // At most once a minute per server process, unless forced (cron).
  if (!force && now.getTime() - lastRun < 60_000) return;
  lastRun = now.getTime();
  const [row] = await db.select({ timeZone: club.timeZone }).from(club).limit(1);
  if (!row) return;
  await phaseEvents(now, row.timeZone);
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
          params: { month: vote.month, until: vote.voteUntil.toISOString(), zone },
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
  // at it.
  const since = new Date(now.getTime() - 7 * DAY);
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
            AND ${notes.position} <= ${upTo} AND ${notes.createdAt} > ${since}) +
          (SELECT count(*) FROM ${characters} WHERE ${characters.bookId} = ${book.id}
            AND ${characters.position} <= ${upTo} AND ${characters.createdAt} > ${since}) +
          (SELECT count(*) FROM ${characterTakes} JOIN ${characters} ON ${characters.id} = ${characterTakes.characterId}
            WHERE ${characters.bookId} = ${book.id} AND ${characters.position} <= ${upTo}
            AND ${characterTakes.position} <= ${upTo} AND ${characterTakes.createdAt} > ${since}) +
          (SELECT count(*) FROM ${quotes} WHERE ${quotes.bookId} = ${book.id}
            AND ${quotes.position} <= ${upTo} AND ${quotes.createdAt} > ${since}) AS n`);
      if (Number(recent?.n ?? 0) > 0) continue;
      await notify([reader.id], {
        kind: "clubQuiet",
        params: { title: book.title },
        href: `/books/${book.id}`,
        dedupeKey: `clubQuiet:${book.id}:${week}`,
      });
    }
  }

  // Kept 30 days.
  await db.delete(notifications).where(lt(notifications.updatedAt, new Date(now.getTime() - 30 * DAY)));
  await claim(`daily:${today}`);
}
