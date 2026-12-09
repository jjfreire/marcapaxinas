import { describe, expect, it } from "vitest";

import { memberNameKey } from "@/lib/names";

describe("memberNameKey", () => {
  it("ignores case, accents and extra spaces", () => {
    expect(memberNameKey("Ánxela")).toBe(memberNameKey("anxela"));
    expect(memberNameKey("  María  José ")).toBe(memberNameKey("maria jose"));
    expect(memberNameKey("Noa")).not.toBe(memberNameKey("Noah"));
  });
  it("drops any combining mark (ñ is n plus a tilde) but keeps other letters", () => {
    expect(memberNameKey("Iñaki")).toBe("inaki");
    expect(memberNameKey("Øyvind")).toBe("øyvind");
  });
});
