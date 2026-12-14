import { describe, expect, it } from "vitest";

import { pickStamps, rank, stampValues, type Tally, type Vote, votePhase } from "@/lib/votes";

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

describe("rank", () => {
  const t = (id: string, points: number, stamps: number, topStamps: number, day = 1): Tally => ({
    id,
    points,
    stamps,
    topStamps,
    createdAt: new Date(`2026-12-0${day}T10:00:00Z`),
  });

  it("the most points wins, no tiebreak needed", () => {
    expect(rank([t("a", 8, 3, 1), t("b", 11, 4, 2), t("c", 10, 5, 1)])).toEqual({
      order: ["b", "c", "a"],
      winners: ["b"],
      tiebreak: null,
    });
  });

  it("a tie on points goes to the one more people stamped", () => {
    // The January 2027 vote, if one more 1 lands on the second.
    expect(rank([t("verano", 11, 4, 2), t("asasinato", 11, 6, 1)])).toEqual({
      order: ["asasinato", "verano"],
      winners: ["asasinato"],
      tiebreak: "stamps",
    });
  });

  it("then to the one with more of the highest stamp", () => {
    expect(rank([t("a", 9, 4, 1), t("b", 9, 4, 2)])).toEqual({ order: ["b", "a"], winners: ["b"], tiebreak: "topStamps" });
  });

  it("still tied: all of them, for an admin to pick", () => {
    expect(rank([t("a", 6, 3, 1, 2), t("b", 6, 3, 1, 1), t("c", 2, 1, 0)])).toEqual({
      order: ["b", "a", "c"],
      winners: ["b", "a"],
      tiebreak: null,
    });
  });

  it("nobody voted: every candidate tied at 0", () => {
    expect(rank([t("a", 0, 0, 0, 1), t("b", 0, 0, 0, 2)]).winners).toEqual(["a", "b"]);
  });

  it("no candidates, no winner", () => {
    expect(rank([])).toEqual({ order: [], winners: [], tiebreak: null });
  });

  it("keeps one order for a tie put forward in the same second (a second round's copies)", () => {
    const tied = [t("b", 1, 1, 1), t("a", 1, 1, 1)];
    expect(rank(tied).order).toEqual(["a", "b"]);
    expect(rank([...tied].reverse()).order).toEqual(["a", "b"]);
  });
});
