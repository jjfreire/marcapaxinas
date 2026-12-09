import { afterEach, describe, expect, it, vi } from "vitest";

import { MIN_INVITE_LENGTH, newInviteCode, seedInviteCode } from "@/lib/invite";

describe("invite codes", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("takes INVITE_CODE as the seed only if it is long enough", () => {
    vi.stubEnv("INVITE_CODE", "short-code");
    expect(seedInviteCode()).toBeNull();
    vi.stubEnv("INVITE_CODE", "x".repeat(MIN_INVITE_LENGTH));
    expect(seedInviteCode()).toBe("x".repeat(MIN_INVITE_LENGTH));
    vi.stubEnv("INVITE_CODE", "");
    expect(seedInviteCode()).toBeNull();
  });
  it("makes new codes long, URL-safe and different", () => {
    const a = newInviteCode();
    expect(a.length).toBeGreaterThanOrEqual(MIN_INVITE_LENGTH);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(newInviteCode()).not.toBe(a);
  });
});
