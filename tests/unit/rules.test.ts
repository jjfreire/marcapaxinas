import { describe, expect, it } from "vitest";

import { isLonely } from "@/lib/club-reading";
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
