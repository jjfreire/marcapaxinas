import { describe, expect, it } from "vitest";

import { isLonely, ratesWithClub, readWithClub } from "@/lib/club-reading";
import { minutesLeftToEdit, withinEditWindow } from "@/lib/discussion";
import { mayWithdraw } from "@/lib/votes";

describe("the edit window", () => {
  const written = new Date("2026-12-09T10:00:00Z");
  it("is open until its last millisecond, and says how long is left", () => {
    expect(withinEditWindow(written, 15, new Date("2026-12-09T10:14:59.999Z"))).toBe(true);
    expect(withinEditWindow(written, 15, new Date("2026-12-09T10:15:00Z"))).toBe(false);
    expect(minutesLeftToEdit(written, 15, new Date("2026-12-09T10:07:30Z"))).toBe(8);
    expect(minutesLeftToEdit(written, 15, new Date("2026-12-09T10:20:00Z"))).toBe(0);
  });
});

describe("club rules", () => {
  it("calls a book lonely with one reader, not with none or two", () => {
    expect([0, 1, 2].map(isLonely)).toEqual([false, true, false]);
  });

  it("lets its author or an admin withdraw a suggestion", () => {
    expect(mayWithdraw(true, false)).toBe(true);
    expect(mayWithdraw(false, true)).toBe(true);
    expect(mayWithdraw(false, false)).toBe(false);
  });
});

describe("reading with the club", () => {
  const end = new Date("2026-12-01T00:00:00Z"); // November's end
  const before = new Date("2026-11-20T00:00:00Z");
  const after = new Date("2026-12-05T00:00:00Z");
  it("counts who joined in the month and didn't leave before it ended", () => {
    expect(readWithClub({ joinedAt: before, leftAt: null }, end)).toBe(true);
    expect(readWithClub({ joinedAt: before, leftAt: after }, end)).toBe(true);
    expect(readWithClub({ joinedAt: before, leftAt: new Date("2026-11-25T00:00:00Z") }, end)).toBe(false);
    expect(readWithClub({ joinedAt: after, leftAt: null }, end)).toBe(false);
  });
  it("waits for the ratings of club readers who still read it and are members", () => {
    expect(ratesWithClub({ joinedAt: before, leftAt: null, removedAt: null }, end)).toBe(true);
    expect(ratesWithClub({ joinedAt: before, leftAt: after, removedAt: null }, end)).toBe(false);
    expect(ratesWithClub({ joinedAt: before, leftAt: null, removedAt: after }, end)).toBe(false);
    expect(ratesWithClub({ joinedAt: after, leftAt: null, removedAt: null }, end)).toBe(false);
  });
});
