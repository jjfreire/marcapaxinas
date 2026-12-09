import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";

import { notes, progress } from "@/db/schema";
import { aheadOf, atEnd, canSee, effectiveProgress, reachedBy, unlockedBetween, visibleAt } from "@/lib/spoilers";

const dialect = new SQLiteSyncDialect();
const sql = (q: Parameters<SQLiteSyncDialect["sqlToQuery"]>[0]) => dialect.sqlToQuery(q);

describe("the spoiler rule", () => {
  it("shows what is at or before your progress, in the query", () => {
    expect(sql(visibleAt(notes.position, 3))).toMatchObject({ sql: '"notes"."position" <= ?', params: [3] });
  });

  it("counts what is past it, never more", () => {
    expect(sql(aheadOf(notes.position, 3))).toMatchObject({ sql: '"notes"."position" > ?', params: [3] });
  });

  it("unlocks only what moving forward made visible", () => {
    expect(sql(unlockedBetween(notes.position, 2, 5))).toMatchObject({
      sql: '("notes"."position" > ? and "notes"."position" <= ?)',
      params: [2, 5],
    });
  });

  it("notifies only readers who have reached the position", () => {
    expect(sql(reachedBy(progress.position, 4))).toMatchObject({ sql: '"progress"."position" >= ?', params: [4] });
  });

  it("agrees in JS at the boundary", () => {
    expect(canSee(3, 3)).toBe(true);
    expect(canSee(4, 3)).toBe(false);
    expect(canSee(0, 0)).toBe(true);
  });

  it("keeps final reflections for the book's end", () => {
    expect(atEnd(12, 12)).toBe(true);
    expect(atEnd(11, 12)).toBe(false);
  });

  it("sees the whole book when peeking, and your progress otherwise", () => {
    expect(effectiveProgress({ length: 20 }, { position: 4, peeking: true })).toBe(20);
    expect(effectiveProgress({ length: 20 }, { position: 4, peeking: false })).toBe(4);
  });
});
