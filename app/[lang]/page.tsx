import { cn } from "cn";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { joinBook } from "@/app/[lang]/books/reading";
import { Kicker, PageSkeleton, Title } from "@/components/blocks";
import { ProgressForm } from "@/components/progress-form";
import { PublicLanding } from "@/components/public-landing";
import { Timeline } from "@/components/timeline";
import { Button, buttonVariants } from "@/components/ui/button";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { canAddBooks } from "@/lib/books";
import { currentWallTime } from "@/lib/data";
import { formatDeadline, formatMeeting, formatMonth, formatMonthInText, plural } from "@/lib/format";
import type { Book } from "@/lib/data";
import type { Phase, Vote } from "@/lib/votes";
import { getHome, type HomeBook } from "@/lib/home";
import { countNewsForBooks } from "@/lib/news";
import { reflectedBooks } from "@/lib/reflections";
import { listLiveVotes } from "@/lib/votes";
import { memberPage } from "@/lib/page";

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
    const [home, liveVotes] = await Promise.all([getHome(member.id, now), listLiveVotes(new Date())]);
    // What others wrote since my last visit to each book's tabs (M5).
    const [news, reflected] = await Promise.all([
      countNewsForBooks(member.id, [
        ...home.reading.map((b) => ({ id: b.id, progress: b.position })),
        ...home.finished.map((b) => ({ id: b.id, progress: b.length })),
      ]),
      reflectedBooks(
        member.id,
        home.finished.map((b) => b.id),
      ),
    ]);
    // A vote running (or waiting for its winner) comes first: it has a
    // deadline, and nobody should miss it.
    const voteCards = liveVotes.map(({ vote, phase }) => (
      <VoteCard key={vote.id} vote={vote} phase={phase} zone={club.timeZone} dict={dict} locale={locale} />
    ));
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
          {voteCards}
          <p className="text-muted-foreground">{dict.home.noBook}</p>
          {addLink}
        </>
      );
    }

    return (
      <>
        <Title>{formatMonth(locale, month)}</Title>
        {voteCards}
        <HomeSection id="home-reading" title={dict.home.readingTitle} count={home.reading.length} dict={dict}>
          {home.reading.length === 0 ? (
            <p className="text-muted-foreground">
              {home.toJoin.length > 0 ? dict.home.readingNothingJoin : dict.home.readingNothing}
            </p>
          ) : (
            home.reading.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                me={member.id}
                news={news.get(book.id) ?? 0}
                lonely={isLonely(book, month)}
                dict={dict}
                locale={locale}
              />
            ))
          )}
        </HomeSection>
        {home.finished.length > 0 && (
          <HomeSection id="home-finished" title={dict.home.finishedTitle} count={home.finished.length} dict={dict}>
            {home.finished.map((book) => (
              <FinishedCard
                key={book.id}
                book={book}
                news={news.get(book.id) ?? 0}
                reflected={reflected.has(book.id)}
                dict={dict}
                locale={locale}
              />
            ))}
          </HomeSection>
        )}
        {home.toJoin.length > 0 && (
          <HomeSection
            id="home-join"
            title={home.toJoin.length < home.thisMonthCount ? dict.home.moreThisMonth : dict.home.monthBooksTitle}
            count={home.toJoin.length}
            dict={dict}
          >
            {home.toJoin.map((book) => (
              <JoinCard key={book.id} book={book} lonely={isLonely(book, month)} dict={dict} locale={locale} />
            ))}
          </HomeSection>
        )}
        {home.thisMonthCount === 0 && <p className="text-muted-foreground">{dict.home.noBookThisMonth}</p>}
        {/* Always there, so the club's whole shelf is never hard to find. */}
        <Link href={`/${locale}/books?tab=club`} className={cn(buttonVariants({ variant: "link" }), "self-start px-0")}>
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
  }, {
    visitor: ({ dict, locale }) => <PublicLanding dict={dict} locale={locale} />,
  });
}

// A home section whose heading stays at the top while you scroll through
// it, until the next section's heading pushes it out, so you always know
// which shelf a card belongs to. The section, not the page, is the sticky's
// containing block: that is what ends it at the section's bottom (iOS
// Safari included). It sticks below the safe-area inset (like the book
// bar), so there's no extra gap when it isn't stuck. Focused controls keep
// clear of it and of the bottom nav through `html`'s scroll padding
// (globals.css). No count when it's 0: the empty line below says so.
function HomeSection({
  id,
  title,
  count,
  dict,
  children,
}: {
  id: string;
  title: string;
  count: number;
  dict: Dictionary;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2
        id={id}
        className="sticky top-[env(safe-area-inset-top,0px)] z-[5] border-b border-foreground bg-background pt-3 pb-1.5 font-serif text-lg leading-tight font-bold"
      >
        {count > 0 ? fmt(dict.home.sectionCount, { title, count }) : title}
      </h2>
      {children}
    </section>
  );
}

// The checkout card (DESIGN.md): a 1px edge and a stacked-cards edge under
// it, as if more cards were in the drawer.
const cardClass =
  "flex flex-col gap-3 rounded-md border border-border bg-card p-4 text-card-foreground shadow-[0_3px_0_-1px_var(--card),0_3px_0_0_var(--border),0_6px_0_-1px_var(--card),0_6px_0_0_var(--border)]";

function BookCard({
  book,
  me,
  news,
  lonely,
  dict,
  locale,
}: {
  book: HomeBook & { position: number };
  me: string;
  news: number;
  lonely: boolean;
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
      <Timeline unit={book.anchorUnit} length={book.length} readers={book.readers} me={me} dict={dict} showDetails />
      <LonelyLine lonely={lonely} dict={dict} />
      <MeetingLine book={book} dict={dict} locale={locale} />
      <ProgressForm book={book} mine={book.position} dict={dict} locale={locale} memberId={me} />
      <NewsLine count={news} dict={dict} />
      <Link href={`/${locale}/books/${book.id}`} className={buttonVariants({ size: "lg" })}>
        {dict.bookPage.goToDiscussion}
      </Link>
    </article>
  );
}

// A vote running or waiting for its winner: flat on the paper under an
// ink rule (cards are only for books), its state in stamp red.
function VoteCard({
  vote,
  phase,
  zone,
  dict,
  locale,
}: {
  vote: Vote;
  phase: Phase;
  zone: string;
  dict: Dictionary;
  locale: Locale;
}) {
  const v = dict.votes;
  const [state, line] =
    phase === "call"
      ? [v.kickerCall, fmt(v.homeCall, { date: formatDeadline(locale, vote.suggestUntil, zone) })]
      : phase === "voting"
        ? [v.kickerVoting, fmt(v.homeVoting, { date: formatDeadline(locale, vote.voteUntil, zone) })]
        : [v.kickerClosed, v.homeClosed];
  return (
    <section aria-labelledby={`vote-${vote.id}`} className="flex flex-col gap-1.5 border-t-2 border-foreground pt-2">
      <Kicker className="text-stamp">{state}</Kicker>
      <h2 id={`vote-${vote.id}`} className="font-serif text-lg leading-snug font-bold">
        {fmt(v.title, { month: formatMonthInText(locale, vote.month) })}
      </h2>
      <p>{line}</p>
      <Link href={`/${locale}/votes/${vote.id}`} className={cn(buttonVariants({ variant: "outline" }), "mt-1 self-start")}>
        {v.goToVote}
      </Link>
    </section>
  );
}

// A finished book while its meetup is still ahead: when and where, and the
// way back to the conversation. No timeline or progress control. Compact
// and quiet, flat on the paper with no stacked edge: it's done and only
// waits for the meetup.
// "3 novedades": what others wrote since my last look, in stamp red
// because it's for me. Nothing when there's nothing new.
function NewsLine({ count, dict }: { count: number; dict: Dictionary }) {
  if (count === 0) return null;
  return <p className="text-sm font-bold text-stamp">{plural(dict.home.newsCount, count)}</p>;
}

function FinishedCard({
  book,
  news,
  reflected,
  dict,
  locale,
}: {
  book: Book;
  news: number;
  reflected: boolean;
  dict: Dictionary;
  locale: Locale;
}) {
  return (
    <article
      aria-labelledby={`done-${book.id}`}
      className="flex flex-col gap-1.5 rounded-md border border-border bg-background px-4 py-3"
    >
      <Kicker>{formatMonth(locale, book.month)}</Kicker>
      <h3 id={`done-${book.id}`} className="font-serif text-lg leading-snug font-bold">
        {book.title}
      </h3>
      <p className="-mt-1 text-sm text-muted-foreground italic">{book.author}</p>
      {book.meetingAt && <MeetingLine book={book} dict={dict} locale={locale} />}
      <NewsLine count={news} dict={dict} />
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link href={`/${locale}/books/${book.id}`} className={buttonVariants({ variant: "outline" })}>
          {dict.bookPage.goToDiscussion}
        </Link>
        {/* Finished: the time for a final reflection, until there's one. */}
        {!reflected && (
          <Link href={`/${locale}/books/${book.id}#reflection-write`} className={cn(buttonVariants({ variant: "link" }), "px-0")}>
            {dict.reflections.write}
          </Link>
        )}
      </div>
    </article>
  );
}

function MeetingLine({ book, dict, locale }: { book: Book; dict: Dictionary; locale: Locale }) {
  if (!book.meetingAt) return null;
  return (
    <p className="text-sm">
      {fmt(dict.home.meeting, { date: formatMeeting(locale, book.meetingAt) })}
      {book.meetingPlace && ` ${fmt(dict.home.meetingPlace, { place: book.meetingPlace })}`}
    </p>
  );
}


// A book of this month I don't read: who reads it, and "Me apunto". A
// dashed card-edge border instead of the stacked edge: not in my drawer
// yet. It echoes the button's dashed stamp without a second patch of red.
function JoinCard({ book, lonely, dict, locale }: { book: HomeBook; lonely: boolean; dict: Dictionary; locale: Locale }) {
  const titleId = `join-${book.id}`;
  const shown = book.readers.slice(0, 6);
  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col gap-2 rounded-md border-2 border-dashed border-muted-foreground/50 bg-card p-4 text-card-foreground"
    >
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
                className="-ml-1.5 grid size-[30px] place-items-center rounded-full border-[1.5px] border-foreground bg-card text-xs font-bold uppercase first:ml-0"
              >
                {Array.from(r.name.trim())[0] ?? "?"}
              </span>
            ))}
          </span>
        )}
        <span className="text-sm text-muted-foreground">{readers(dict, book.readers.length)}</span>
      </div>
      <LonelyLine lonely={lonely} dict={dict} />
      <form action={joinBook} className="mt-1">
        <input type="hidden" name="bookId" value={book.id} />
        <Button type="submit" variant="stamp" size="lg" aria-describedby={titleId}>
          {dict.bookPage.join}
        </Button>
      </form>
    </article>
  );
}

// A book of this month with a single reader isn't a club reading yet: it
// needs another one by the end of its month (M6, decided 2026-11-27).
function isLonely(book: HomeBook, month: string) {
  return book.month === month && book.readers.length === 1;
}

function LonelyLine({ lonely, dict }: { lonely: boolean; dict: Dictionary }) {
  if (!lonely) return null;
  return <p className="text-sm text-muted-foreground">{dict.shelves.needsAnotherReader}</p>;
}

function readers(dict: Dictionary, count: number) {
  if (count === 0) return dict.shelf.readersNone;
  if (count === 1) return dict.shelf.readersOne;
  return fmt(dict.shelf.readersOther, { count });
}
