import { describe, expect, it } from "vitest";

import { pickStamps, stampValues, type Vote, votePhase } from "@/lib/votes";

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

describe("pickStamps", () => {
  const ids = new Set(["a", "b", "c", "d"]);

  it("takes every stamp put down", () => {
    expect(pickStamps([3, 2, 1], { p3: "a", p2: "b", p1: "c" }, ids, "d")).toEqual({
      picked: [
        { points: 3, suggestionId: "a" },
        { points: 2, suggestionId: "b" },
        { points: 1, suggestionId: "c" },
      ],
    });
  });

  it("lets the rest stay unplaced, whichever they are", () => {
    expect(pickStamps([3, 2, 1], { p3: "a" }, ids, null)).toEqual({ picked: [{ points: 3, suggestionId: "a" }] });
    expect(pickStamps([3, 2, 1], { p1: "d" }, ids, null)).toEqual({ picked: [{ points: 1, suggestionId: "d" }] });
  });

  it("needs at least one", () => {
    expect(pickStamps([3, 2, 1], {}, ids, null)).toEqual({ error: "stampNone" });
  });

  it("ignores stamps the vote doesn't have", () => {
    // 3 candidates: only 2 and 1.
    expect(pickStamps([2, 1], { p3: "a" }, ids, null)).toEqual({ error: "stampNone" });
  });

  it("keeps each stamp on a different book", () => {
    expect(pickStamps([3, 2, 1], { p3: "a", p1: "a" }, ids, null)).toEqual({ error: "stampDifferent" });
  });

  it("never on your own suggestion", () => {
    expect(pickStamps([3, 2, 1], { p3: "a", p2: "d" }, ids, "d")).toEqual({ error: "stampOwn" });
  });

  it("only on this vote's candidates", () => {
    expect(pickStamps([3, 2, 1], { p3: "z" }, ids, null)).toEqual({ error: "invalidForm" });
  });
});
