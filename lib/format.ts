import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { instantToWall } from "@/lib/zoned";

export type AnchorUnit = "chapter" | "page" | "percent";

// "cap. 7", "páx. 85", "50 %".
export function formatPosition(dict: Dictionary, unit: AnchorUnit, n: number) {
  return fmt(dict.units[unit].short, { n });
}

// A reader's progress: "Sin empezar", "cap. 7" or "Terminado". `position`
// is the unit's pattern ("cap. {n}"), so a Client Component can take just
// these three strings.
export type PositionCopy = { position: string; notStarted: string; finished: string };

export function positionText(copy: PositionCopy, length: number, n: number) {
  return n === 0 ? copy.notStarted : n >= length ? copy.finished : fmt(copy.position, { n });
}

// Every count in the dictionaries is { one, other } (Galician, Spanish
// and English only need those two forms).
export type Plural = { one: string; other: string };

// { one: "1 punto", other: "{count} puntos" } -> the right one, filled in
// with the count and any other `params`.
export function plural(copy: Plural, count: number, params: Record<string, string | number> = {}) {
  return fmt(count === 1 ? copy.one : copy.other, { count, ...params });
}

// "2026-12" -> "2027-01".
export function nextMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

// "YYYY-MM" -> "Xaneiro de 2027" (only the first letter capitalised:
// CSS `capitalize` would give "Xaneiro De 2027").
export function formatMonth(locale: Locale, month: string) {
  const [year, m] = month.split("-").map(Number);
  const text = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(year, m - 1, 1));
  return capitalise(locale, text);
}

// The same inside a sentence: "votación para marzo de 2027" (Intl's own
// case: lowercase in gl and es, "March 2027" in en).
export function formatMonthInText(locale: Locale, month: string) {
  const [year, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(year, m - 1, 1));
}

// The twelve month names, January first, as a list item starts:
// "Xaneiro", "Febreiro"… (Intl gives them lowercase in gl and es).
export function monthNames(locale: Locale) {
  const name = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
  return Array.from({ length: 12 }, (_, i) => capitalise(locale, name.format(Date.UTC(2000, i, 1))));
}

function capitalise(locale: Locale, text: string) {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

// "YYYY-MM-DDTHH:mm" (local wall-clock) -> "venres, 29 de xaneiro, 20:00".
// With `withYear`, the year too ("…, 29 de enero de 2026, 20:00"), for a
// meetup outside the current year.
export function formatMeeting(locale: Locale, wallTime: string, { withYear = false } = {}) {
  const [date, time] = wallTime.split("T");
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return meetingFormatter(locale, withYear).format(Date.UTC(y, mo - 1, d, h, mi));
}

function meetingFormatter(locale: Locale, withYear = false) {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" as const } : {}),
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

// What a browser needs to write a meetup as `formatMeeting` does, built
// on the server: browsers may lack Galician date data (Chrome falls back
// to the phone's language), Node has every locale.
export type MeetingFormat = {
  parts: { type: string; value: string }[];
  weekdays: string[]; // Sunday first, as getUTCDay()
  months: string[];
  dayPeriods: [string, string]; // am, pm
  hourCycle: string;
};

export function meetingFormat(locale: Locale): MeetingFormat {
  const formatter = meetingFormatter(locale);
  const part = (date: number, type: string) => formatter.formatToParts(date).find((p) => p.type === type)?.value ?? "";
  return {
    // Node's format() writes a plain space before "PM" where its parts
    // have a narrow no-break one; match format().
    parts: formatter
      .formatToParts(Date.UTC(2000, 0, 1, 20))
      .map(({ type, value }) => ({ type, value: value.replaceAll("\u202f", " ") })),
    // 2000-01-02 was a Sunday.
    weekdays: Array.from({ length: 7 }, (_, i) => part(Date.UTC(2000, 0, 2 + i, 12), "weekday")),
    months: Array.from({ length: 12 }, (_, i) => part(Date.UTC(2000, i, 1, 12), "month")),
    dayPeriods: [part(Date.UTC(2000, 0, 1, 8), "dayPeriod"), part(Date.UTC(2000, 0, 1, 20), "dayPeriod")],
    hourCycle: formatter.resolvedOptions().hourCycle ?? "h23",
  };
}

// Same output as `formatMeeting`, from a `meetingFormat()`; safe in the
// browser.
export function formatMeetingWith(format: MeetingFormat, wallTime: string) {
  const [date, time] = wallTime.split("T");
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hour = { h11: h % 12, h12: h % 12 || 12, h24: h || 24 }[format.hourCycle] ?? h;
  return format.parts
    .map(({ type, value }) => {
      switch (type) {
        case "weekday":
          return format.weekdays[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
        case "month":
          return format.months[mo - 1];
        case "day":
          return String(d);
        case "hour":
          return pad(hour);
        case "minute":
          return pad(mi);
        case "dayPeriod":
          return format.dayPeriods[h < 12 ? 0 : 1];
        default:
          return value;
      }
    })
    .join("");
}

// A day ("YYYY-MM-DD", the club's) without its weekday or year: "14 de
// decembro", "December 14". With `formatWeekday` ("sábado", "Saturday"),
// so each language's sentence puts them together its own way.
export function formatDayMonth(locale: Locale, day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(Date.UTC(y, m - 1, d));
}

export function formatWeekday(locale: Locale, day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(Date.UTC(y, m - 1, d));
}

// A deadline (an instant) as the club reads it: "venres, 10 de xaneiro,
// 22:00" in the club's time zone.
export function formatDeadline(locale: Locale, date: Date, zone: string) {
  return formatMeeting(locale, instantToWall(date, zone));
}

// Only the deadline's day, with its month: "21 de decembro", "December
// 21". The month is always there, so two deadlines in different months
// still read right side by side.
export function formatDeadlineDay(locale: Locale, date: Date, zone: string) {
  return formatDayMonth(locale, instantToWall(date, zone).slice(0, 10));
}

// A rating, "7,8" or "8" in the reader's language: one decimal, dropped
// when whole.
// People in a list, by name in the reader's language ("Óscar" before
// "Zoe"). SQLite sorts by bytes, so lists of people sort with this, not
// in the query.
export function byName(locale: string) {
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  return (a: { name: string }, b: { name: string }) => collator.compare(a.name, b.name);
}

export function formatScore(locale: string, score: number) {
  return score.toLocaleString(locale, { maximumFractionDigits: 1 });
}
