import { cn } from "cn";

import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { type Book, currentWallTime } from "@/lib/data";
import { formatMeeting } from "@/lib/format";

// "Quedada: sábado, 14 de diciembre, 19:00 en Café Moderno": on home's
// card and under a book's author on its page (where the meetup
// notifications lead). It stays after the day, as a record, in `muted`;
// outside the current year it says the year, so an old one isn't taken
// for an upcoming one. Nothing without a meetup. Reads the clock: render
// it inside <Suspense>, as every member page is.
export async function MeetingLine({
  book,
  dict,
  locale,
  timeZone,
  className = "text-sm",
}: {
  book: Pick<Book, "meetingAt" | "meetingPlace">;
  timeZone: string;
  dict: Dictionary;
  locale: Locale;
  className?: string;
}) {
  if (!book.meetingAt) return null;
  // Both wall-clock "YYYY-MM-DDTHH:mm", so they compare as strings.
  const now = await currentWallTime(timeZone);
  const past = book.meetingAt < now;
  const withYear = book.meetingAt.slice(0, 4) !== now.slice(0, 4);
  return (
    <p className={cn(className, past && "text-muted-foreground")}>
      {fmt(dict.home.meeting, { date: formatMeeting(locale, book.meetingAt, { withYear }) })}
      {book.meetingPlace && ` ${fmt(dict.home.meetingPlace, { place: book.meetingPlace })}`}
    </p>
  );
}
