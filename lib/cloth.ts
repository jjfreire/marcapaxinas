import "server-only";

import { asc, desc, gt, lte, sql } from "drizzle-orm";

import type { db as database } from "@/db";
import { books, cloths } from "@/db/schema";
import type { Cloth } from "@/components/cloth";

// A small stable number from a book's id.
export function idHash(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

// A new book's binding cloth (decided 2026-12-02): one that neither the
// two books just before it nor the one right after it have, in (month,
// created_at) order, so neighbours on the shelf differ; which of the
// other four comes from its id, so the pick is deterministic. Picked
// once: editing a book never changes it.
export function pickCloth(id: string, neighbours: readonly string[]): Cloth {
  const free = cloths.filter((c) => !neighbours.includes(c));
  return free[idHash(id) % free.length];
}

type Db = Pick<typeof database, "select">;

// The cloths of a new book's neighbours. Being the newest, it comes after
// every book of its month and of earlier months (the two before it), and
// before the first book of a later month (the one after it).
export async function clothNeighbours(tx: Db, month: string): Promise<string[]> {
  const [before, after] = await Promise.all([
    tx
      .select({ cloth: books.cloth })
      .from(books)
      .where(lte(books.month, month))
      .orderBy(desc(books.month), desc(books.createdAt), desc(sql`rowid`))
      .limit(2),
    tx
      .select({ cloth: books.cloth })
      .from(books)
      .where(gt(books.month, month))
      .orderBy(asc(books.month), asc(books.createdAt), asc(sql`rowid`))
      .limit(1),
  ]);
  return [...before, ...after].map((r) => r.cloth);
}

// Run it in the transaction that inserts the book, so two books created at
// once can't both take the same cloth.
export async function newBookCloth(tx: Db, id: string, month: string): Promise<Cloth> {
  return pickCloth(id, await clothNeighbours(tx, month));
}
