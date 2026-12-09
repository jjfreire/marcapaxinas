import { describe, expect, it } from "vitest";

import { es } from "@/i18n/dictionaries/es";
import { FORGOTTEN_NAME, memberNameKey, shownName } from "@/lib/names";
import { notificationText } from "@/lib/notify-text";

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

describe("a member deleted for good", () => {
  it("shows as a former member, and nobody else does", () => {
    expect(shownName(FORGOTTEN_NAME, "Antiguo miembro")).toBe("Antiguo miembro");
    expect(shownName("Ana", "Antiguo miembro")).toBe("Ana");
  });
  it("is a former member in replies already in someone's bell", () => {
    const text = notificationText(es, "es", "reply", { name: FORGOTTEN_NAME, by: "x", title: "Rayuela" }, 1);
    expect(text).toBe("Antiguo miembro ha respondido a tu nota en «Rayuela»");
  });
});
