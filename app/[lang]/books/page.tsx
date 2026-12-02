import { cn } from "cn";
import { cookies } from "next/headers";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { Bookshelf, type Spine, type YearShelfView } from "@/components/bookshelf";
import { Kicker, PageSkeleton, StampText, Title } from "@/components/blocks";
import { ClothStrip } from "@/components/cloth";
import { RememberShelf } from "@/components/remember-shelf";
import { RatingBar } from "@/components/rating-bar";
import { Button, buttonVariants } from "@/components/ui/button";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { canAddBooks } from "@/lib/books";
import { currentMonth } from "@/lib/data";
import { renderNow } from "@/lib/discussion";
import { formatMonth, formatMonthInText, formatScore, plural } from "@/lib/format";
import { memberPage } from "@/lib/page";
import { RichText } from "@/lib/rich-text";
import { monthsToCome } from "@/lib/shelf-ghosts";
import { SHELF_COOKIE, shelfCardTitleId } from "@/lib/shelf-ids";
import {
  clubShelf,
  getMine,
  hasRead,
  type Mine,
  myShelf,
  type ShelfCard,
  shelfCards,
  type ShelfRow,
  listBooksWithReaders,
  type YearShelf,
} from "@/lib/shelf";

import { revealDue } from "./[id]/rating/reveal";
import { readNow } from "./shelf-actions";

type View = "club" | "mine";

export default function BooksPage({ searchParams }: PageProps<"/[lang]/books">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Shelves searchParams={searchParams} />
    </Suspense>
  );
}

// Two card-index tabs, two shelves (M6, decided 2026-11-27): the club's
// (this month's and upcoming books as a list, then a bookshelf of the
// books the club read, one shelf per year by the book's month) and mine
// (what I'm reading now and the upcoming ones I joined as a list, then the
// books I finished, one shelf per year by when I finished them). Without
// `?tab=` it opens on the shelf I looked at last (a cookie, 2026-11-30),
// else on mine, or on the club's if I read none. `?tab=all` (before M6)
// is the club's.
function Shelves({ searchParams }: Pick<PageProps<"/[lang]/books">, "searchParams">) {
  return memberPage(async ({ member, club, dict, locale }) => {
    // Ratings whose deadline passed are revealed before the shelf shows.
    await revealDue(await renderNow());
    const [{ tab: asked }, jar, rows, mine, month] = await Promise.all([
      searchParams,
      cookies(),
      listBooksWithReaders(),
      getMine(member.id),
      currentMonth(),
    ]);
    const readsAny = [...mine.values()].some((m) => m.isReader);
    const tab = asked ?? jar.get(SHELF_COOKIE)?.value;
    const view: View =
      tab === "club" || tab === "all" ? "club" : tab === "mine" ? "mine" : readsAny ? "mine" : "club";
    const isMine = (b: ShelfRow) => !!mine.get(b.id)?.isReader;

    let lists: { id: string; title: string; books: ShelfRow[] }[];
    let shelves: YearShelf[];
    if (view === "club") {
      lists = [
        { id: "reading", title: dict.shelf.reading, books: rows.filter((b) => b.month === month) },
        { id: "upcoming", title: dict.shelf.upcoming, books: rows.filter((b) => b.month > month).reverse() },
      ];
      shelves = await clubShelf(rows, month, club.timeZone);
    } else {
      const unfinished = rows.filter((b) => isMine(b) && !mine.get(b.id)!.finished);
      lists = [
        { id: "reading", title: dict.shelves.readingNow, books: unfinished.filter((b) => b.month <= month) },
        { id: "upcoming", title: dict.shelf.upcoming, books: unfinished.filter((b) => b.month > month).reverse() },
      ];
      shelves = myShelf(rows, mine, club.timeZone);
    }
    // Adding a book is about what's coming: its row closes the club's
    // "Upcoming" list, which shows even when empty (decided 2026-11-30).
    const canAdd = view === "club" && canAddBooks(member, club);
    lists = lists.filter((l) => l.books.length > 0 || (canAdd && l.id === "upcoming"));
    const onShelf = shelves.flatMap((s) => s.books);
    const cards = await shelfCards(onShelf, mine);

    return (
      <>
        <Title>{dict.shelf.title}</Title>
        <ShelfTabs view={view} dict={dict} locale={locale} />
        {/* Only a shelf someone chose (a tab tapped, a link with `?tab=`)
            is remembered, never the default rule's pick. */}
        {asked !== undefined && <RememberShelf view={view} />}
        {view === "mine" && lists.length === 0 && shelves.length === 0 && (
          <p className="text-muted-foreground">
            {dict.shelves.mineEmpty}{" "}
            <Link href={`/${locale}/books?tab=club`} className="text-foreground underline decoration-rule underline-offset-4">
              {dict.home.seeAllBooks}
            </Link>
          </p>
        )}
        {lists.map((section) => (
          <ShelfSection key={section.id} id={`shelf-${section.id}`} title={section.title}>
            <ul>
              {section.books.map((book) => (
                <li key={book.id} className="border-b border-rule">
                  <Link href={`/${locale}/books/${book.id}`} className="flex flex-col gap-0.5 py-3">
                    <span className="text-xs text-muted-foreground uppercase">{formatMonth(locale, book.month)}</span>
                    <span className="font-serif text-lg leading-snug font-bold">{book.title}</span>
                    <span className="italic">{book.author}</span>
                    <span className="mt-0.5 text-sm text-muted-foreground">
                      {isMine(book) ? <MyStamp book={book} mine={mine.get(book.id)!} dict={dict} /> : readers(dict, book)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {canAdd && section.id === "upcoming" && (
              <>
                {section.books.length === 0 && <p className="py-3 text-muted-foreground">{dict.shelves.upcomingEmpty}</p>}
                <Link
                  href={`/${locale}/books/new`}
                  className="mt-3 flex min-h-11 items-center gap-2 rounded-md border-2 border-dashed border-muted-foreground/50 px-4 py-2 font-bold hover:bg-card"
                >
                  <span aria-hidden>+</span>
                  {dict.shelves.addBook}
                </Link>
              </>
            )}
          </ShelfSection>
        ))}
        {(view === "club" || lists.length > 0 || shelves.length > 0) && (
          <ShelfSection id="shelf-read" title={view === "club" ? dict.shelves.clubRead : dict.shelves.mineRead}>
            {shelves.length === 0 ? (
              <p className="text-muted-foreground">{view === "club" ? dict.shelves.clubEmpty : dict.shelves.mineShelfEmpty}</p>
            ) : (
              <Bookshelf
                id={view}
                shelves={shelves.map((s) => yearView(s, view, mine, cards, dict, locale, month, rows.some((b) => b.month === month)))}
                cards={Object.fromEntries(
                  onShelf.map((b) => [
                    b.id,
                    <BookCard key={b.id} book={b} card={cards.get(b.id)!} mine={mine.get(b.id)} dict={dict} locale={locale} />,
                  ]),
                )}
                copy={{ listView: dict.shelves.listView, shelfView: dict.shelves.shelfView, close: dict.shelves.close }}
              />
            )}
          </ShelfSection>
        )}
      </>
    );
  });
}

function ShelfSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <h2 id={id} className="flex items-center gap-3">
        <Kicker>{title}</Kicker>
        <span className="h-px flex-1 bg-rule" aria-hidden />
      </h2>
      {children}
    </section>
  );
}

// Same card-index tabs as a book's page (lib/book-page.tsx).
function ShelfTabs({ view, dict, locale }: { view: View; dict: Dictionary; locale: Locale }) {
  const tabs: { id: View; label: string }[] = [
    { id: "club", label: dict.shelves.club },
    { id: "mine", label: dict.shelves.mine },
  ];
  return (
    <nav aria-label={dict.shelves.tabsLabel} className="flex gap-1 border-b-[1.5px] border-foreground">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={`/${locale}/books?tab=${t.id}`}
          aria-current={t.id === view ? "page" : undefined}
          className={cn(
            "inline-flex h-11 items-center rounded-t-md border-[1.5px] border-b-0 border-border px-3 text-sm font-bold text-muted-foreground uppercase hover:text-foreground",
            // Only the open tab drops over the base line and hides it, like an
            // open card; the others stop above it so their edges never cross it.
            "aria-[current=page]:-mb-[1.5px] aria-[current=page]:border-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

// --- Spines ------------------------------------------------------------------

// A small stable number from a book's id, so a spine keeps its tone and
// height when books are added around it.
function hash(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

// Thickness from the book's length, as pages (a chapter is about 15),
// clamped: 44px (a touch target) to 76px.
function thickness(book: ShelfRow) {
  const pages = book.anchorUnit === "page" ? book.length : book.anchorUnit === "chapter" ? book.length * 15 : 300;
  return Math.round(Math.min(76, Math.max(44, 44 + (pages - 150) / 12)));
}

function shortMonth(locale: Locale, month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(Date.UTC(y, m - 1, 1)).replace(".", "");
}

function yearView(
  shelf: YearShelf,
  view: View,
  mine: Map<string, Mine>,
  cards: Map<string, ShelfCard>,
  dict: Dictionary,
  locale: Locale,
  month: string,
  thisMonthHasBook: boolean,
): YearShelfView {
  // The months to come (decided 2026-12-02): on the club's shelf, in this
  // year's row only, an empty place for each month from this one to
  // December with no book on the shelf (this month only if it has no book
  // at all), newest first like the spines.
  const ghosts =
    view === "club"
      ? monthsToCome(shelf.year, month, new Set(shelf.books.map((b) => b.month)), thisMonthHasBook).map((m) =>
          shortMonth(locale, m),
        )
      : [];
  return {
    year: shelf.year,
    label: fmt(dict.shelves.shelfLabel, { year: shelf.year }),
    ghosts,
    spines: shelf.books.map((book): Spine => {
      const h = hash(book.id);
      const club = cards.get(book.id)?.rating?.club;
      const rating = club && {
        score: club.average,
        label: fmt(dict.ratings.clubScore, { score: formatScore(locale, club.average) }),
        text: formatScore(locale, club.average),
      };
      const quiet = view === "club" && !hasRead(mine.get(book.id));
      const name = [
        fmt(dict.shelves.spineName, { title: book.title, author: book.author, month: formatMonthInText(locale, book.month) }),
        quiet ? dict.shelves.notRead : null,
        rating ? rating.label : null,
      ]
        .filter(Boolean)
        .join(", ");
      const year = book.month.slice(0, 4);
      return {
        id: book.id,
        name,
        title: book.title,
        author: book.author,
        month: shortMonth(locale, book.month),
        monthLong: formatMonth(locale, book.month),
        year: year === shelf.year ? undefined : year,
        width: thickness(book),
        height: 192 + (h % 3) * 12,
        cloth: book.cloth,
        quiet,
        rating: rating || undefined,
      };
    }),
  };
}

// --- A pulled-out spine's card -------------------------------------------------

// The checkout card (DESIGN.md), as on home.
const cardClass =
  "flex flex-col gap-3 rounded-md border border-border bg-card p-4 text-card-foreground shadow-[0_3px_0_-1px_var(--card),0_3px_0_0_var(--border),0_6px_0_-1px_var(--card),0_6px_0_0_var(--border)]";

function BookCard({
  book,
  card,
  mine,
  dict,
  locale,
}: {
  book: ShelfRow;
  card: ShelfCard;
  mine: Mine | undefined;
  dict: Dictionary;
  locale: Locale;
}) {
  const titleId = shelfCardTitleId(book.id);
  const read = hasRead(mine);
  const href = `/${locale}/books/${book.id}`;
  const { club, later } = card.rating ?? { club: null, later: null };
  const hidden = card.totalQuotes - card.visibleQuotes;
  return (
    <article aria-labelledby={titleId} className={cardClass}>
      <header className="flex flex-col gap-1">
        {/* The book's cloth, as on its spine (and its page's header); none
            while the spine is quiet (a book I haven't read). */}
        {read && <ClothStrip cloth={book.cloth} className="mb-1 h-2 w-12" />}
        <p className="flex flex-wrap justify-between gap-x-4">
          <Kicker>{formatMonth(locale, book.month)}</Kicker>
          {card.pickerName && <Kicker>{fmt(dict.home.pickedBy, { name: card.pickerName })}</Kicker>}
        </p>
        <h3 id={titleId} className="font-serif text-2xl leading-tight font-bold">
          {book.title}
        </h3>
        <p className="italic">{book.author}</p>
        <div className="mt-1 h-0.5 bg-stamp" aria-hidden />
      </header>
      {(club || later) && (
        <div className="flex flex-col gap-1">
          {club && (
            <RatingBar
              score={club.average}
              label={fmt(dict.ratings.clubScore, { score: formatScore(locale, club.average) })}
              text={formatScore(locale, club.average)}
            />
          )}
          {later && (
            <p className="text-sm text-muted-foreground">
              {later.count === 1
                ? fmt(dict.ratings.laterOne, { score: formatScore(locale, later.average) })
                : fmt(dict.ratings.laterOther, { count: later.count, score: formatScore(locale, later.average) })}
            </p>
          )}
        </div>
      )}
      {card.quotes.length > 0 && (
        <section aria-label={dict.shelves.quotesTitle} className="flex flex-col gap-3">
          <Kicker>{dict.shelves.quotesTitle}</Kicker>
          {card.quotes.map((q) => (
            <figure key={q.id} className="flex flex-col gap-1">
              <blockquote className="border-l-2 border-primary pl-4 font-serif leading-relaxed">
                <RichText text={q.text} />
              </blockquote>
              <figcaption className="pl-4 text-sm text-muted-foreground">{q.author}</figcaption>
            </figure>
          ))}
          {card.visibleQuotes > card.quotes.length && (
            <Link href={`${href}/quotes`} className={cn(buttonVariants({ variant: "link" }), "self-start px-0")}>
              {plural(dict.shelves.allQuotes, card.visibleQuotes)}
            </Link>
          )}
        </section>
      )}
      {read && hidden > 0 && <p className="text-sm text-muted-foreground">{plural(dict.shelves.quotesAhead, hidden)}</p>}
      {read ? (
        <Link href={href} className={buttonVariants({ size: "lg" })}>
          {dict.bookPage.goToDiscussion}
        </Link>
      ) : (
        <ReadLate book={book} waiting={card.waiting} dict={dict} locale={locale} titleId={titleId} />
      )}
    </article>
  );
}

// Reading late (M6): what is waiting for me, as counts only (nothing
// positioned), and "Léelo ahora", which joins the book and goes to it.
function ReadLate({
  book,
  waiting,
  dict,
  locale,
  titleId,
}: {
  book: ShelfRow;
  waiting: ShelfCard["waiting"];
  dict: Dictionary;
  locale: Locale;
  titleId: string;
}) {
  const s = dict.shelves;
  const parts = waiting
    ? [
        [s.waitingNotes, waiting.notes],
        [s.waitingQuotes, waiting.quotes],
        [s.waitingCharacters, waiting.characters],
        [s.waitingReflections, waiting.reflections],
      ]
        .filter(([, n]) => (n as number) > 0)
        .map(([copy, n]) => plural(copy as { one: string; other: string }, n as number))
    : [];
  return (
    <div className="flex flex-col gap-2 pt-1">
      <Kicker>{s.waitingTitle}</Kicker>
      <p>{parts.length > 0 ? new Intl.ListFormat(locale, { type: "conjunction" }).format(parts) : s.waitingNothing}</p>
      <p className="text-sm text-muted-foreground">{s.readNowHint}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
        <form action={readNow}>
          <input type="hidden" name="lang" value={locale} />
          <input type="hidden" name="bookId" value={book.id} />
          <Button type="submit" variant="stamp" size="lg" aria-describedby={titleId}>
            {s.readNow}
          </Button>
        </form>
        <Link href={`/${locale}/books/${book.id}`} className={cn(buttonVariants({ variant: "link" }), "px-0")}>
          {dict.bookPage.goToDiscussion}
        </Link>
      </div>
    </div>
  );
}

// How far I read a book: a stamp ("TERMINADO", "HASTA CAP. 9") or "not
// started".
function MyStamp({ book, mine, dict }: { book: ShelfRow; mine: Mine; dict: Dictionary }) {
  if (mine.finished) return <StampText>{dict.home.finished}</StampText>;
  if (mine.position === 0) return <>{dict.home.notStarted}</>;
  return <StampText>{fmt(dict.units[book.anchorUnit].upTo, { n: mine.position })}</StampText>;
}

function readers(dict: Dictionary, book: ShelfRow) {
  if (book.readers === 0) return dict.shelf.readersNone;
  if (book.readers === 1) return dict.shelf.readersOne;
  return fmt(dict.shelf.readersOther, { count: book.readers });
}
