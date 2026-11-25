import "server-only";

import { asc } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { books, club, members } from "@/db/schema";

export type Club = typeof club.$inferSelect;
export type Book = typeof books.$inferSelect;

export async function getClub(): Promise<Club | null> {
  const [row] = await db.select().from(club).limit(1);
  return row ?? null;
}

export async function countMembers(): Promise<number> {
  return db.$count(members);
}

export async function listMembers() {
  return db.select().from(members).orderBy(asc(members.name));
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

