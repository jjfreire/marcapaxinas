import { describe, expect, it } from "vitest";

import { stampValues, type Vote, votePhase } from "@/lib/votes";

const vote = (over: Partial<Vote> = {}): Vote =>
  ({
    id: "v",
    month: "2027-01",
    suggestUntil: new Date("2026-12-10T21:00:00Z"),
    voteUntil: new Date("2026-12-17T21:00:00Z"),
    cancelledAt: null,
    confirmedAt: null,
    ...over,
  }) as Vote;

describe("votePhase", () => {
  it("takes suggestions until the call's deadline", () => {
    expect(votePhase(vote(), new Date("2026-12-10T20:59:59Z"), 0)).toBe("call");
  });

  it("votes from the call's deadline with two candidates or more", () => {
    expect(votePhase(vote(), new Date("2026-12-10T21:00:00Z"), 2)).toBe("voting");
  });

  it("skips voting with fewer than two candidates", () => {
    expect(votePhase(vote(), new Date("2026-12-11T00:00:00Z"), 1)).toBe("closed");
  });

  it("closes at the voting deadline", () => {
    expect(votePhase(vote(), new Date("2026-12-17T21:00:00Z"), 3)).toBe("closed");
  });

  it("is done once confirmed and cancelled above all", () => {
    expect(votePhase(vote({ confirmedAt: new Date() }), new Date("2026-12-01"), 3)).toBe("done");
    expect(votePhase(vote({ confirmedAt: new Date(), cancelledAt: new Date() }), new Date("2026-12-01"), 3)).toBe(
      "cancelled",
    );
  });
});

describe("stampValues", () => {
  it("gives one stamp fewer than candidates, at most 3-2-1", () => {
    expect(stampValues(0)).toEqual([]);
    expect(stampValues(1)).toEqual([]);
    expect(stampValues(2)).toEqual([1]);
    expect(stampValues(3)).toEqual([2, 1]);
    expect(stampValues(7)).toEqual([3, 2, 1]);
  });
});
