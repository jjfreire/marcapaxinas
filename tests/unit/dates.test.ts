import { describe, expect, it } from "vitest";

import { monthEndsAt, monthStartsAt, ratingDeadline } from "@/lib/club-reading";
import { instantToWall, wallDaysAhead, wallToInstant } from "@/lib/zoned";

const MADRID = "Europe/Madrid";

describe("wall time in the club's zone", () => {
  it("is the club's month on the 1st, not the server's (UTC)", () => {
    // 23:30 UTC on the 31st is already 00:30 on the 1st in Madrid.
    expect(instantToWall(new Date("2026-12-31T23:30:00Z"), MADRID)).toBe("2027-01-01T00:30");
  });

  it("round-trips across the daylight saving change", () => {
    for (const wall of ["2027-03-28T01:30", "2027-03-28T03:30", "2027-10-31T12:00", "2026-12-14T19:00"]) {
      expect(instantToWall(wallToInstant(wall, MADRID)!, MADRID)).toBe(wall);
    }
  });

  it("rejects impossible dates", () => {
    expect(wallToInstant("2027-02-30T10:00", MADRID)).toBeNull();
    expect(wallToInstant("2027-01-01T24:00", MADRID)).toBeNull();
  });

  it("puts a new vote's deadlines days ahead at a given hour", () => {
    expect(wallDaysAhead(new Date("2026-12-09T23:30:00Z"), MADRID, 7, 22)).toBe("2026-12-17T22:00");
  });
});

describe("a book's month", () => {
  it("starts and ends at midnight in the club's zone", () => {
    expect(monthStartsAt("2027-01", MADRID).toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(monthEndsAt("2027-01", MADRID).toISOString()).toBe("2027-01-31T23:00:00.000Z");
    expect(monthEndsAt("2026-12", MADRID)).toEqual(monthStartsAt("2027-01", MADRID));
  });
});

describe("ratingDeadline", () => {
  it("is the meetup when there is one", () => {
    expect(ratingDeadline({ month: "2027-01", meetingAt: "2027-02-05T19:00" }, MADRID)).toEqual({
      at: new Date("2027-02-05T18:00:00Z"),
      day: "2027-02-05",
      meetup: true,
    });
  });

  it("is the end of the next month without one", () => {
    expect(ratingDeadline({ month: "2027-01", meetingAt: null }, MADRID)).toEqual({
      at: new Date("2027-02-28T23:00:00Z"),
      day: "2027-02-28",
      meetup: false,
    });
  });
});
