import Link from "next/link";
import { Suspense } from "react";

import { Kicker, PageSkeleton, Title } from "@/components/blocks";
import { buttonVariants } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { canAddBooks } from "@/lib/books";
import { currentMonth } from "@/lib/data";
import { formatMonth } from "@/lib/format";
import { memberPage } from "@/lib/page";
import { listBooksWithReaders } from "@/lib/shelf";

export default function BooksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Shelf />
    </Suspense>
  );
}

type Row = Awaited<ReturnType<typeof listBooksWithReaders>>[number];

// Every book, split by month: this month's (reading), later ones
// (upcoming, soonest first) and earlier ones (read, latest first).
function Shelf() {
  return memberPage(async ({ member, club, dict, locale }) => {
    const [rows, month] = await Promise.all([listBooksWithReaders(), currentMonth()]);
    const sections = [
      { id: "reading", title: dict.shelf.reading, books: rows.filter((b) => b.month === month) },
      { id: "upcoming", title: dict.shelf.upcoming, books: rows.filter((b) => b.month > month).reverse() },
      { id: "read", title: dict.shelf.read, books: rows.filter((b) => b.month < month) },
    ].filter((s) => s.books.length > 0);

    return (
      <>
        <Title>{dict.shelf.title}</Title>
        {sections.length === 0 && <p className="text-muted-foreground">{dict.shelf.empty}</p>}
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
                    <span className="font-mono text-xs text-muted-foreground uppercase">
                      {formatMonth(locale, book.month)}
                    </span>
                    <span className="font-serif text-lg leading-snug font-bold">{book.title}</span>
                    <span className="italic">{book.author}</span>
                    <span className="font-mono text-sm text-muted-foreground">{readers(dict, book)}</span>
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

function readers(dict: Dictionary, book: Row) {
  if (book.readers === 0) return dict.shelf.readersNone;
  if (book.readers === 1) return dict.shelf.readersOne;
  return fmt(dict.shelf.readersOther, { count: book.readers });
}
