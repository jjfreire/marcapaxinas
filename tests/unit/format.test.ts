import { describe, expect, it } from "vitest";

import { locales, negotiateLocale } from "@/i18n/config";
import { byName, formatDeadlineDay, formatMeeting, formatMeetingWith, meetingFormat } from "@/lib/format";

describe("formatMeetingWith", () => {
  // The browser's copy must write a meetup exactly as the server does.
  it.each(locales)("matches formatMeeting in %s", (locale) => {
    const format = meetingFormat(locale);
    for (const wall of ["2026-12-14T19:00", "2027-01-01T00:05", "2027-06-30T12:30", "2027-02-28T23:59"]) {
      expect(formatMeetingWith(format, wall)).toBe(formatMeeting(locale, wall).replaceAll(" ", " "));
    }
  });
});

describe("formatDeadlineDay", () => {
  // Two deadlines side by side ("until December 28… until January 4") must
  // each say their month, read in the club's zone, not the server's.
  it("says the day and its month in the club's time zone", () => {
    const newYear = new Date("2026-12-31T15:00:00Z"); // 1 January, 00:00 in Tokyo
    expect(formatDeadlineDay("es", newYear, "Asia/Tokyo")).toBe("1 de enero");
    expect(formatDeadlineDay("gl", newYear, "Asia/Tokyo")).toBe("1 de xaneiro");
    expect(formatDeadlineDay("en", newYear, "Asia/Tokyo")).toBe("January 1");
    expect(formatDeadlineDay("es", newYear, "Europe/Madrid")).toBe("31 de diciembre");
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
