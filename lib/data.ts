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
  await connection();
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

