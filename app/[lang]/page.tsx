import { cn } from "cn";
import Link from "next/link";
import { Suspense } from "react";

import { joinBook } from "@/app/[lang]/books/reading";
import { Kicker, PageSkeleton, StampText, Title } from "@/components/blocks";
import { Timeline } from "@/components/timeline";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { canAddBooks } from "@/lib/books";
import { currentWallTime } from "@/lib/data";
import { formatMeeting, formatMonth, formatPosition } from "@/lib/format";
import type { Book } from "@/lib/data";
import { getHome, type HomeBook } from "@/lib/home";
import { memberPage } from "@/lib/page";

import { setProgress } from "./actions";

export default function HomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Home />
    </Suspense>
  );
}

// My unfinished books from any month (newest month first), the ones I
// finished until their meetup passes, then this month's books I don't read.
// Everything else is on the Books screen.
function Home() {
  return memberPage(async ({ member, club, dict, locale }) => {
    const now = await currentWallTime();
    const month = now.slice(0, 7);
    const home = await getHome(member.id, now);
    const addLink = canAddBooks(member, club) && (
      <Link
        href={`/${locale}/books/new`}
        className={buttonVariants({ variant: home.hasBooks ? "outline" : "default", className: "self-start" })}
      >
        {home.hasBooks ? dict.home.addBook : dict.home.addFirstBook}
      </Link>
    );

    if (!home.hasBooks) {
      return (
        <>
          <Title>{formatMonth(locale, month)}</Title>
          <p className="text-muted-foreground">{dict.home.noBook}</p>
          {addLink}
        </>
      );
    }

    return (
      <>
        <Title>{formatMonth(locale, month)}</Title>
        <section aria-labelledby="home-reading" className="flex flex-col gap-5">
          <SectionHeading id="home-reading">{dict.home.readingTitle}</SectionHeading>
          {home.reading.length === 0 ? (
            <p className="text-muted-foreground">
              {home.toJoin.length > 0 ? dict.home.readingNothingJoin : dict.home.readingNothing}
            </p>
          ) : (
            home.reading.map((book) => (
              <BookCard key={book.id} book={book} me={member.id} dict={dict} locale={locale} />
            ))
          )}
        </section>
        {home.finished.length > 0 && (
          <section aria-labelledby="home-finished" className="flex flex-col gap-3">
            <SectionHeading id="home-finished">{dict.home.finishedTitle}</SectionHeading>
            {home.finished.map((book) => (
              <FinishedCard key={book.id} book={book} dict={dict} locale={locale} />
            ))}
          </section>
        )}
        {home.toJoin.length > 0 && (
          <section aria-labelledby="home-join" className="flex flex-col gap-3">
            <SectionHeading id="home-join">
              {home.toJoin.length < home.thisMonthCount ? dict.home.moreThisMonth : dict.home.monthBooksTitle}
            </SectionHeading>
            {home.toJoin.map((book) => (
              <JoinCard key={book.id} book={book} dict={dict} locale={locale} />
            ))}
          </section>
        )}
        {home.thisMonthCount === 0 && <p className="text-muted-foreground">{dict.home.noBookThisMonth}</p>}
        {/* Always there, so the club's whole shelf is never hard to find. */}
        <Link href={`/${locale}/books?tab=all`} className={cn(buttonVariants({ variant: "link" }), "self-start px-0")}>
          {dict.home.seeAllBooks}
        </Link>
        {home.next && (
          <p className="text-muted-foreground">
            {dict.home.upcoming}: <span className="text-foreground italic">{home.next.title}</span> (
            {formatMonth(locale, home.next.month)})
          </p>
        )}
        {addLink}
      </>
    );
  });
}

function SectionHeading({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="flex items-center gap-3">
      <Kicker>{children}</Kicker>
      <span className="h-px flex-1 bg-rule" aria-hidden />
    </h2>
  );
}

// The checkout card (DESIGN.md): a 1px edge and a stacked-cards edge under
// it, as if more cards were in the drawer.
const cardClass =
  "flex flex-col gap-3 rounded-md border border-border bg-card p-4 text-card-foreground shadow-[0_3px_0_-1px_var(--card),0_3px_0_0_var(--border),0_6px_0_-1px_var(--card),0_6px_0_0_var(--border)]";

function BookCard({
  book,
  me,
  dict,
  locale,
}: {
  book: HomeBook & { position: number };
  me: string;
  dict: Dictionary;
  locale: Locale;
}) {
  return (
    <article aria-labelledby={`book-${book.id}`} className={cardClass}>
      <header className="flex flex-col gap-1">
        <p className="flex flex-wrap justify-between gap-x-4">
          <Kicker>{formatMonth(locale, book.month)}</Kicker>
          {book.pickerName && <Kicker>{fmt(dict.home.pickedBy, { name: book.pickerName })}</Kicker>}
        </p>
        <h3 id={`book-${book.id}`} className="font-serif text-2xl leading-tight font-bold">
          {book.title}
        </h3>
        <p className="italic">{book.author}</p>
        <div className="mt-1 h-0.5 bg-stamp" aria-hidden />
      </header>
      <Timeline unit={book.anchorUnit} length={book.length} readers={book.readers} me={me} dict={dict} />
      <MeetingLine book={book} dict={dict} locale={locale} />
      <ProgressForm book={book} mine={book.position} dict={dict} />
      <Link href={`/${locale}/books/${book.id}`} className={buttonVariants({ size: "lg" })}>
        {dict.bookPage.goToDiscussion}
      </Link>
    </article>
  );
}

// A finished book while its meetup is still ahead: when and where, and the
// way back to the conversation. No timeline or progress control.
function FinishedCard({ book, dict, locale }: { book: Book; dict: Dictionary; locale: Locale }) {
  return (
    <article aria-labelledby={`done-${book.id}`} className="flex flex-col gap-2 rounded-md border border-border bg-card p-4">
      <p className="flex flex-wrap items-center justify-between gap-x-4">
        <Kicker>{formatMonth(locale, book.month)}</Kicker>
        <StampText>{dict.home.finished}</StampText>
      </p>
      <h3 id={`done-${book.id}`} className="font-serif text-xl leading-tight font-bold">
        {book.title}
      </h3>
      <p className="italic">{book.author}</p>
      {book.meetingAt && <MeetingLine book={book} dict={dict} locale={locale} />}
      <Link href={`/${locale}/books/${book.id}`} className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
        {dict.bookPage.goToDiscussion}
      </Link>
    </article>
  );
}

function MeetingLine({ book, dict, locale }: { book: Book; dict: Dictionary; locale: Locale }) {
  if (!book.meetingAt) return null;
  return (
    <p className="font-mono text-sm">
      {fmt(dict.home.meeting, { date: formatMeeting(locale, book.meetingAt) })}
      {book.meetingPlace && ` ${fmt(dict.home.meetingPlace, { place: book.meetingPlace })}`}
    </p>
  );
}

function ProgressForm({ book, mine, dict }: { book: HomeBook; mine: number; dict: Dictionary }) {
  const id = `position-${book.id}`;
  const positions = Array.from({ length: book.length + 1 }, (_, n) => n);
  const label = (n: number) =>
    n === 0
      ? dict.home.notStarted
      : n === book.length
        ? `${formatPosition(dict, book.anchorUnit, n)} (${dict.home.finished})`
        : formatPosition(dict, book.anchorUnit, n);

  return (
    <form action={setProgress} className="flex flex-col gap-2">
      <input type="hidden" name="bookId" value={book.id} />
      <label htmlFor={id} className="font-medium">
        {dict.home.myProgress}
      </label>
      <div className="flex gap-2">
        {book.anchorUnit === "chapter" && book.length <= 300 ? (
          <NativeSelect id={id} name="position" defaultValue={mine} key={mine}>
            {positions.map((n) => (
              <NativeSelectOption key={n} value={n}>
                {label(n)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <Input
            id={id}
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
  );
}

// A book of this month I don't read: who reads it, and "Me apunto".
function JoinCard({ book, dict, locale }: { book: HomeBook; dict: Dictionary; locale: Locale }) {
  const titleId = `join-${book.id}`;
  const shown = book.readers.slice(0, 6);
  return (
    <article aria-labelledby={titleId} className={`${cardClass} gap-2`}>
      <h3 id={titleId} className="font-serif text-lg leading-snug font-bold">
        <Link href={`/${locale}/books/${book.id}`} className="inline-flex min-h-11 items-center underline decoration-rule underline-offset-4">
          {book.title}
        </Link>
      </h3>
      <p className="-mt-1 italic">{book.author}</p>
      <div className="flex items-center gap-3">
        {shown.length > 0 && (
          <span className="flex" aria-hidden>
            {shown.map((r) => (
              <span
                key={r.id}
                className="-ml-1.5 grid size-[30px] place-items-center rounded-full border-[1.5px] border-foreground bg-card font-mono text-xs font-bold uppercase first:ml-0"
              >
                {Array.from(r.name.trim())[0] ?? "?"}
              </span>
            ))}
          </span>
        )}
        <span className="font-mono text-sm text-muted-foreground">{readers(dict, book.readers.length)}</span>
      </div>
      <form action={joinBook} className="mt-1">
        <input type="hidden" name="bookId" value={book.id} />
        <Button type="submit" variant="stamp" size="lg" aria-describedby={titleId}>
          {dict.bookPage.join}
        </Button>
      </form>
    </article>
  );
}

function readers(dict: Dictionary, count: number) {
  if (count === 0) return dict.shelf.readersNone;
  if (count === 1) return dict.shelf.readersOne;
  return fmt(dict.shelf.readersOther, { count });
}
