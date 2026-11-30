import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Book } from "@/lib/data";
import { formatMeeting } from "@/lib/format";

// "Quedada: sábado, 14 de diciembre, 19:00 en Café Moderno": on home's
// card and under a book's author on its page (where the meetup
// notifications lead). It stays after the day, as a record. Nothing
// without a meetup.
export function MeetingLine({
  book,
  dict,
  locale,
  className = "text-sm",
}: {
  book: Pick<Book, "meetingAt" | "meetingPlace">;
  dict: Dictionary;
  locale: Locale;
  className?: string;
}) {
  if (!book.meetingAt) return null;
  return (
    <p className={className}>
      {fmt(dict.home.meeting, { date: formatMeeting(locale, book.meetingAt) })}
      {book.meetingPlace && ` ${fmt(dict.home.meetingPlace, { place: book.meetingPlace })}`}
    </p>
  );
}
