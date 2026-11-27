import "server-only";

import { asc, eq, isNull, or } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { books, club, members } from "@/db/schema";

// Everything but the push keys, which only lib/push.ts reads: the club
// row goes into every page's context.
const clubFields = {
  id: club.id,
  name: club.name,
  anchorUnit: club.anchorUnit,
  editWindowMinutes: club.editWindowMinutes,
  booksAddedBy: club.booksAddedBy,
  timeZone: club.timeZone,
  createdAt: club.createdAt,
};
export type Club = { [K in keyof typeof clubFields]: (typeof club.$inferSelect)[K] };
export type Book = typeof books.$inferSelect;

export async function getClub(): Promise<Club | null> {
  const [row] = await db.select(clubFields).from(club).limit(1);
  return row ?? null;
}

// Members still in the club: removed ones keep their row (and their name
// on what they wrote) but are never listed or counted.
export async function countMembers(): Promise<number> {
  return db.$count(members, isNull(members.removedAt));
}

// `keep` is listed even if removed: the member a book already names as
// its picker, so editing the book doesn't silently drop them.
export async function listMembers(keep?: string | null) {
  const active = isNull(members.removedAt);
  return db
    .select()
    .from(members)
    .where(keep ? or(active, eq(members.id, keep)) : active)
    .orderBy(asc(members.name));
}

// "YYYY-MM" for today, in the server's time zone. Reads the clock, so it
// marks the render as request-time.
export async function currentMonth(): Promise<string> {
  return (await currentWallTime()).slice(0, 7);
}

// "YYYY-MM-DDTHH:mm" now, in the server's time zone: the same shape as a
// book's meetingAt (local wall time), so the two compare as strings.
export async function currentWallTime(): Promise<string> {
  await connection();
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

