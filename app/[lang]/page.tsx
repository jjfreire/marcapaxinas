import Link from "next/link";
import { Suspense } from "react";

import { buttonClass, Card, inputClass, secondaryButtonClass, Skeleton } from "@/components/ui";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { type Book, getCurrentBook, getNextBook, getProgressBoard, listMembers } from "@/lib/data";
import { formatMeeting, formatMonth, formatPosition } from "@/lib/format";
import { memberPage } from "@/lib/page";

import { setProgress } from "./actions";

export default function HomePage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Home />
    </Suspense>
  );
}

function Home() {
  return memberPage(async ({ member, dict, locale }) => {
    const book = await getCurrentBook();
    if (!book) {
      return (
        <Card className="flex flex-col items-start gap-4">
          <p className="text-muted">{dict.home.noBook}</p>
          {member.isAdmin && (
            <Link href={`/${locale}/books/new`} className={buttonClass}>
              {dict.home.addFirstBook}
            </Link>
          )}
        </Card>
      );
    }
    const [board, members, next] = await Promise.all([
      getProgressBoard(book.id),
      listMembers(),
      getNextBook(book),
    ]);
    const mine = board.find((row) => row.id === member.id)?.position ?? 0;
    const picker = members.find((m) => m.id === book.pickedBy);

    return (
      <>
        <BookCard book={book} pickerName={picker?.name} dict={dict} locale={locale} />
        <ProgressForm book={book} mine={mine} dict={dict} />
        <Board book={book} board={board} member={member} dict={dict} />
        {next && (
          <p className="text-sm text-muted">
            {dict.home.upcoming}: <span className="text-ink">{next.title}</span> ·{" "}
            {formatMonth(locale, next.month)}
          </p>
        )}
        {member.isAdmin && (
          <Link href={`/${locale}/books/new`} className={`${secondaryButtonClass} self-start`}>
            {dict.home.addBook}
          </Link>
        )}
      </>
    );
  });
}

function BookCard({
  book,
  pickerName,
  dict,
  locale,
}: {
  book: Book;
  pickerName?: string;
  dict: Dictionary;
  locale: Locale;
}) {
  return (
    <Card className="flex flex-col gap-1">
      <p className="text-sm text-muted">{formatMonth(locale, book.month)}</p>
      <h1 className="font-serif text-3xl font-semibold leading-tight">{book.title}</h1>
      <p className="text-lg">{book.author}</p>
      {pickerName && (
        <p className="text-sm text-muted">{fmt(dict.home.pickedBy, { name: pickerName })}</p>
      )}
      {book.meetingAt && (
        <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-sm">
          {fmt(dict.home.meeting, { date: formatMeeting(locale, book.meetingAt) })}
          {book.meetingPlace && ` ${fmt(dict.home.meetingPlace, { place: book.meetingPlace })}`}
        </p>
      )}
    </Card>
  );
}

function ProgressForm({ book, mine, dict }: { book: Book; mine: number; dict: Dictionary }) {
  const positions = Array.from({ length: book.length + 1 }, (_, n) => n);
  const label = (n: number) =>
    n === 0
      ? dict.home.notStarted
      : n === book.length
        ? `${formatPosition(dict, book.anchorUnit, n)} · ${dict.home.finished}`
        : formatPosition(dict, book.anchorUnit, n);

  return (
    <Card>
      <form action={setProgress} className="flex flex-col gap-2">
        <input type="hidden" name="bookId" value={book.id} />
        <label htmlFor="position" className="text-sm font-medium">
          {dict.home.myProgress}
        </label>
        <div className="flex gap-2">
          {book.anchorUnit === "chapter" && book.length <= 300 ? (
            <select id="position" name="position" defaultValue={mine} key={mine} className={inputClass}>
              {positions.map((n) => (
                <option key={n} value={n}>
                  {label(n)}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="position"
              name="position"
              type="number"
              min={0}
              max={book.length}
              defaultValue={mine}
              key={mine}
              className={inputClass}
            />
          )}
          <button type="submit" className={buttonClass}>
            {dict.common.save}
          </button>
        </div>
      </form>
    </Card>
  );
}

function Board({
  book,
  board,
  member,
  dict,
}: {
  book: Book;
  board: { id: string; name: string; avatar: string | null; position: number }[];
  member: Member;
  dict: Dictionary;
}) {
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-medium">{dict.home.progressTitle}</h2>
      <ul className="flex flex-col gap-3">
        {board.map((row) => (
          <li key={row.id} className="flex flex-col gap-1">
            <div className="flex justify-between gap-3 text-sm">
              <span className={row.id === member.id ? "font-semibold" : ""}>
                {row.avatar} {row.name}
              </span>
              <span className="text-muted">
                {row.position === 0
                  ? dict.home.notStarted
                  : row.position >= book.length
                    ? dict.home.finished
                    : formatPosition(dict, book.anchorUnit, row.position)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${(row.position / book.length) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
