import { describe, expect, it } from "vitest";

import { locales, negotiateLocale } from "@/i18n/config";
import { byName, formatMeeting, formatMeetingWith, meetingFormat } from "@/lib/format";

describe("formatMeetingWith", () => {
  // The browser's copy must write a meetup exactly as the server does.
  it.each(locales)("matches formatMeeting in %s", (locale) => {
    const format = meetingFormat(locale);
    for (const wall of ["2026-12-14T19:00", "2027-01-01T00:05", "2027-06-30T12:30", "2027-02-28T23:59"]) {
      expect(formatMeetingWith(format, wall)).toBe(formatMeeting(locale, wall).replaceAll(" ", " "));
    }
  });
});

describe("negotiateLocale", () => {
  it("picks the first supported language by q-value, ignoring regions", () => {
    expect(negotiateLocale("fr-FR, gl;q=0.8, es;q=0.9")).toBe("es");
    expect(negotiateLocale("pt-BR,gl-ES;q=0.5")).toBe("gl");
  });

  it("falls back to the default", () => {
    expect(negotiateLocale(null)).toBe("en");
    expect(negotiateLocale("de, fr;q=0.5")).toBe("en");
    expect(negotiateLocale("es;q=0")).toBe("en");
  });
});

describe("byName", () => {
  it("sorts people in the reader's language, not by bytes", () => {
    const people = [{ name: "Zoe" }, { name: "Óscar" }, { name: "ana" }, { name: "Bruno" }];
    expect(people.sort(byName("es")).map((p) => p.name)).toEqual(["ana", "Bruno", "Óscar", "Zoe"]);
  });
});
