import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton, Panel } from "@/components/blocks";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { type Book, getCurrentBook, getNextBook, getProgressBoard, listMembers } from "@/lib/data";
import { formatMeeting, formatMonth, formatPosition } from "@/lib/format";
import { canAddBooks } from "@/lib/books";
import { memberPage } from "@/lib/page";

import { setProgress } from "./actions";

export default function HomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Home />
    </Suspense>
  );
}

function Home() {
  return memberPage(async ({ member, club, dict, locale }) => {
    const book = await getCurrentBook();
    if (!book) {
      return (
        <Panel className="flex flex-col items-start gap-4">
          <p className="text-muted-foreground">{dict.home.noBook}</p>
          {canAddBooks(member, club) && (
            <Link href={`/${locale}/books/new`} className={buttonVariants()}>
              {dict.home.addFirstBook}
            </Link>
          )}
        </Panel>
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
        <Link href={`/${locale}/books/${book.id}`} className={buttonVariants({ size: "lg" })}>
          {dict.bookPage.goToDiscussion}
        </Link>
        <Board book={book} board={board} member={member} dict={dict} />
        {next && (
          <p className="text-sm text-muted-foreground">
            {dict.home.upcoming}: <span className="text-foreground">{next.title}</span> (
            {formatMonth(locale, next.month)})
          </p>
        )}
        {canAddBooks(member, club) && (
          <Link href={`/${locale}/books/new`} className={buttonVariants({ variant: "outline", className: "self-start" })}>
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
    <Panel className="flex flex-col gap-1">
      <p className="text-sm text-muted-foreground">{formatMonth(locale, book.month)}</p>
      <h1 className="font-serif text-3xl font-semibold leading-tight">{book.title}</h1>
      <p className="text-lg">{book.author}</p>
      {pickerName && (
        <p className="text-sm text-muted-foreground">{fmt(dict.home.pickedBy, { name: pickerName })}</p>
      )}
      {book.meetingAt && (
        <p className="mt-3 rounded-lg bg-accent px-3 py-2 text-sm">
          {fmt(dict.home.meeting, { date: formatMeeting(locale, book.meetingAt) })}
          {book.meetingPlace && ` ${fmt(dict.home.meetingPlace, { place: book.meetingPlace })}`}
        </p>
      )}
    </Panel>
  );
}

function ProgressForm({ book, mine, dict }: { book: Book; mine: number; dict: Dictionary }) {
  const positions = Array.from({ length: book.length + 1 }, (_, n) => n);
  const label = (n: number) =>
    n === 0
      ? dict.home.notStarted
      : n === book.length
        ? `${formatPosition(dict, book.anchorUnit, n)} (${dict.home.finished})`
        : formatPosition(dict, book.anchorUnit, n);

  return (
    <Panel>
      <form action={setProgress} className="flex flex-col gap-2">
        <input type="hidden" name="bookId" value={book.id} />
        <label htmlFor="position" className="text-sm font-medium">
          {dict.home.myProgress}
        </label>
        <div className="flex gap-2">
          {book.anchorUnit === "chapter" && book.length <= 300 ? (
            <NativeSelect id="position" name="position" defaultValue={mine} key={mine}>
              {positions.map((n) => (
                <NativeSelectOption key={n} value={n}>
                  {label(n)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <Input
              id="position"
              name="position"
              type="number"
              inputMode="numeric"
              min={0}
              max={book.length}
              defaultValue={mine}
              key={mine}
            />
          )}
          <Button type="submit">{dict.common.save}</Button>
        </div>
      </form>
    </Panel>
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
    <Panel className="flex flex-col gap-3">
      <h2 className="font-medium">{dict.home.progressTitle}</h2>
      <ul className="flex flex-col gap-3">
        {board.map((row) => (
          <li key={row.id} className="flex flex-col gap-1">
            <div className="flex justify-between gap-3 text-sm">
              <span className={row.id === member.id ? "font-semibold" : ""}>
                {row.avatar} {row.name}
              </span>
              <span className="text-muted-foreground">
                {row.position === 0
                  ? dict.home.notStarted
                  : row.position >= book.length
                    ? dict.home.finished
                    : formatPosition(dict, book.anchorUnit, row.position)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(row.position / book.length) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
