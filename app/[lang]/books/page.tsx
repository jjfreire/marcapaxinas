import { cn } from "cn";
import Link from "next/link";
import { Suspense } from "react";

import { Kicker, PageSkeleton, StampText, Title } from "@/components/blocks";
import { buttonVariants } from "@/components/ui/button";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { canAddBooks } from "@/lib/books";
import { currentMonth } from "@/lib/data";
import { formatMonth, formatPosition } from "@/lib/format";
import { memberPage } from "@/lib/page";
import { getMyPositions, listBooksWithReaders } from "@/lib/shelf";

type View = "mine" | "all";

export default function BooksPage({ searchParams }: PageProps<"/[lang]/books">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Shelf searchParams={searchParams} />
    </Suspense>
  );
}

type Row = Awaited<ReturnType<typeof listBooksWithReaders>>[number];

// Two card-index tabs (decided 2026-11-25): "My books" (the ones I read or
// finished, with my stamp) and "All" (the club's whole shelf, so books I
// don't read can be found, joined or seen with spoilers). Both split by
// month: this month's, later ones (soonest first), earlier ones.
function Shelf({ searchParams }: Pick<PageProps<"/[lang]/books">, "searchParams">) {
  return memberPage(async ({ member, club, dict, locale }) => {
    const [{ tab }, rows, mine, month] = await Promise.all([
      searchParams,
      listBooksWithReaders(),
      getMyPositions(member.id),
      currentMonth(),
    ]);
    // Default: my books, unless I read none.
    const view: View = tab === "all" || (tab !== "mine" && mine.size === 0) ? "all" : "mine";
    const shown = view === "mine" ? rows.filter((b) => mine.has(b.id)) : rows;
    const sections = [
      { id: "reading", title: dict.shelf.reading, books: shown.filter((b) => b.month === month) },
      { id: "upcoming", title: dict.shelf.upcoming, books: shown.filter((b) => b.month > month).reverse() },
      { id: "read", title: dict.shelf.read, books: shown.filter((b) => b.month < month) },
    ].filter((s) => s.books.length > 0);

    return (
      <>
        <Title>{dict.shelf.title}</Title>
        <ShelfTabs view={view} dict={dict} locale={locale} />
        {sections.length === 0 && (
          <p className="text-muted-foreground">
            {view === "mine" ? dict.shelf.mineEmpty : dict.shelf.empty}
            {view === "mine" && (
              <>
                {" "}
                <Link href={`/${locale}/books?tab=all`} className="text-foreground underline decoration-rule underline-offset-4">
                  {dict.home.seeAllBooks}
                </Link>
              </>
            )}
          </p>
        )}
        {sections.map((section) => (
          <section key={section.id} aria-labelledby={`shelf-${section.id}`} className="flex flex-col">
            <h2 id={`shelf-${section.id}`} className="flex items-center gap-3">
              <Kicker>{section.title}</Kicker>
              <span className="h-px flex-1 bg-rule" aria-hidden />
            </h2>
            <ul>
              {section.books.map((book) => (
                <li key={book.id} className="border-b border-rule">
                  <Link href={`/${locale}/books/${book.id}`} className="flex flex-col gap-0.5 py-3">
                    <span className="text-xs text-muted-foreground uppercase">
                      {formatMonth(locale, book.month)}
                    </span>
                    <span className="font-serif text-lg leading-snug font-bold">{book.title}</span>
                    <span className="italic">{book.author}</span>
                    <span className="mt-0.5 text-sm text-muted-foreground">
                      {mine.has(book.id) ? <MyStamp book={book} position={mine.get(book.id) ?? 0} dict={dict} /> : readers(dict, book)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {canAddBooks(member, club) && (
          <Link href={`/${locale}/books/new`} className={buttonVariants({ variant: "outline", className: "self-start" })}>
            {dict.home.addBook}
          </Link>
        )}
      </>
    );
  });
}

// Same card-index tabs as a book's page (lib/book-page.tsx).
function ShelfTabs({ view, dict, locale }: { view: View; dict: Dictionary; locale: Locale }) {
  const tabs: { id: View; label: string }[] = [
    { id: "mine", label: dict.shelf.tabMine },
    { id: "all", label: dict.shelf.tabAll },
  ];
  return (
    <nav aria-label={dict.shelf.tabsLabel} className="flex gap-1 border-b-[1.5px] border-foreground">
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

// Where I am on a book I read: a stamp ("TERMINADO", "CAP. 9") or "not
// started".
function MyStamp({ book, position, dict }: { book: Row; position: number; dict: Dictionary }) {
  if (position >= book.length) return <StampText>{dict.home.finished}</StampText>;
  if (position === 0) return <>{dict.home.notStarted}</>;
  return <StampText>{formatPosition(dict, book.anchorUnit, position)}</StampText>;
}

function readers(dict: Dictionary, book: Row) {
  if (book.readers === 0) return dict.shelf.readersNone;
  if (book.readers === 1) return dict.shelf.readersOne;
  return fmt(dict.shelf.readersOther, { count: book.readers });
}
