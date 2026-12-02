import "server-only";

import { desc, lte, sql } from "drizzle-orm";

import type { db as database } from "@/db";
import { books, cloths } from "@/db/schema";
import type { Cloth } from "@/components/cloth";

// A small stable number from a book's id.
export function idHash(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

// A new book's binding cloth (decided 2026-12-02): one the two books just
// before it don't have, in (month, created_at) order, so neighbours on
// the shelf differ; which of the other five comes from its id, so the
// pick is deterministic. Picked once: editing a book never changes it.
export function pickCloth(id: string, before: readonly string[]): Cloth {
  const free = cloths.filter((c) => !before.includes(c));
  return free[idHash(id) % free.length];
}

type Db = Pick<typeof database, "select">;

// The cloths of the two books a new book of `month` follows: being the
// newest, it comes after every book of its month and of earlier months.
export async function clothBefore(tx: Db, month: string): Promise<string[]> {
  const rows = await tx
    .select({ cloth: books.cloth })
    .from(books)
    .where(lte(books.month, month))
    .orderBy(desc(books.month), desc(books.createdAt), desc(sql`rowid`))
    .limit(2);
  return rows.map((r) => r.cloth);
}

export async function newBookCloth(tx: Db, id: string, month: string): Promise<Cloth> {
  return pickCloth(id, await clothBefore(tx, month));
}
