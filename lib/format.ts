import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";

export type AnchorUnit = "chapter" | "page" | "percent";

// "cap. 7", "páx. 85", "50 %".
export function formatPosition(dict: Dictionary, unit: AnchorUnit, n: number) {
  return fmt(dict.units[unit].short, { n });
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
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

// "YYYY-MM-DDTHH:mm" (local wall-clock) -> "venres, 29 de xaneiro, 20:00".
export function formatMeeting(locale: Locale, wallTime: string) {
  const [date, time] = wallTime.split("T");
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(Date.UTC(y, mo - 1, d, h, mi));
}
