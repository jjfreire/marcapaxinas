// Finding your way in a book's pages (decided 2026-11-30): the sticky
// bar with the tabs, index rows, the crumb on an item's page, and
// previous/next.

import { cn } from "cn";
import Link from "next/link";
import type { ReactNode } from "react";

import { BackLink } from "@/components/blocks";
import { ShowWhenPastHeader } from "@/components/compact-bar";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Book } from "@/lib/data";
import type { BookTab } from "@/db/schema";
import type { Level } from "@/lib/book-page";

// One 44px row that sticks to the top: the tabs, on the ink line (the
// way back is next to the title, 2026-11-30, and slides in here once the
// title has scrolled away, 2026-12-13). Paper behind it so the page doesn't show through. Its height
// is covered by `scroll-padding-top` on <html> (globals.css), so focus
// and anchors land below it.
export function BookBar({
  book,
  tab,
  level,
  news,
  dict,
  locale,
  back,
}: {
  book: Book;
  tab: BookTab;
  level: Level;
  news: Record<BookTab, number>;
  dict: Dictionary;
  locale: Locale;
  // The same "←" as by the book's title, sliding in here once the title
  // has scrolled away (2026-12-13).
  back: { href: string; label: string };
}) {
  return (
    <div
      data-book-bar
      className="sticky top-[env(safe-area-inset-top,0px)] z-10 -mx-4 flex items-end border-b-[1.5px] border-foreground bg-background px-4"
    >
      {/* Right after the book's header (lib/book-page.tsx): it watches it. */}
      <ShowWhenPastHeader>
        <BackLink {...back} />
      </ShowWhenPastHeader>
      <Tabs book={book} tab={tab} level={level} news={news} dict={dict} locale={locale} />
    </div>
  );
}

// A row of an index (a position with notes, a character): the whole row is
// the link, bordered, with the main line large, the counts under it and an
// arrow saying it opens something.
export function IndexRow({ href, title, detail }: { href: string; title: ReactNode; detail: ReactNode }) {
  return (
    <Link
      href={href}
      className="flex min-h-14 items-center gap-3 rounded-sm border-[1.5px] border-border bg-card px-4 py-2.5 hover:border-foreground active:bg-muted"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title}
        <span className="text-sm text-muted-foreground">{detail}</span>
      </span>
      <span aria-hidden className="shrink-0 text-xl">
        →
      </span>
    </Link>
  );
}

// An item's section heading, as a one-level breadcrumb (2026-11-30): its
// tab as a link back to the index, "›", then the item itself when it's
// named here ("NOTAS › CAP. 5", a heading), and the rule filling the row.
// Without `current` it's a crumb above the item's own heading
// ("PERSONAJES ›").
export function Crumb({
  parent,
  current,
  dict,
}: {
  parent: { href: string; label: string };
  current?: ReactNode;
  dict: Dictionary;
}) {
  return (
    <nav aria-label={dict.bookPage.crumbs} className="flex items-center gap-3">
      <ol className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm font-bold tracking-widest uppercase">
        <li className="flex items-center gap-2">
          {/* 44px tall for touch; the browser's focus ring stays. */}
          <Link
            href={parent.href}
            className="inline-flex min-h-11 items-center text-muted-foreground underline decoration-rule underline-offset-4 hover:text-foreground"
          >
            {parent.label}
          </Link>
          <span aria-hidden className="text-muted-foreground">
            ›
          </span>
        </li>
        {current && (
          <li>
            {/* The nav and the list already say this is where you are. */}
            <h2>{current}</h2>
          </li>
        )}
      </ol>
      <span className="h-px flex-1 bg-rule" aria-hidden />
    </nav>
  );
}

type Neighbour = { href: string; label: string } | null;

// Previous and next items of the same kind (positions with notes,
// characters): the way sideways, always as visible links, never a swipe
// (2026-11-30). `className` places it (under the heading, or at the end).
export function Neighbours({
  label,
  previous,
  next,
  dict,
  className,
}: {
  label: string;
  previous: Neighbour;
  next: Neighbour;
  dict: Dictionary;
  className?: string;
}) {
  if (!previous && !next) return null;
  return (
    // Two columns, so a long name (a 60-character character in Galician)
    // wraps inside its own half and the two links never run together.
    <nav aria-label={label} className={cn("grid grid-cols-2 gap-x-6 border-rule text-sm", className)}>
      {previous ? (
        <Link href={previous.href} className="flex min-h-11 min-w-0 items-center py-2 break-words">
          ← {fmt(dict.bookPage.previous, { name: previous.label })}
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link href={next.href} className="col-start-2 flex min-h-11 min-w-0 items-center justify-end py-2 text-right break-words">
          {fmt(dict.bookPage.next, { name: next.label })} →
        </Link>
      )}
    </nav>
  );
}

// A card-index tab (a book's tabs, the shelves): the open one drops over
// the base line and hides it, like an open card; the others stop above
// it so their edges never cross it. `aria-current` marks the open one
// ("page", or "true" on a page under it).
export const indexTabClass =
  "inline-flex h-11 shrink-0 items-center rounded-t-md whitespace-nowrap border-[1.5px] border-b-0 border-border px-2 text-sm font-bold min-[360px]:px-3 text-muted-foreground uppercase hover:text-foreground [&[aria-current]]:-mb-[1.5px] [&[aria-current]]:border-foreground [&[aria-current]]:bg-card [&[aria-current]]:text-foreground";

// Card-index tabs (DESIGN.md): the current one is the open card, sitting on
// the ink line below.
function Tabs({
  book,
  tab,
  level,
  news,
  dict,
  locale,
}: {
  book: Book;
  tab: BookTab;
  level: Level;
  news: Record<BookTab, number>;
  dict: Dictionary;
  locale: Locale;
}) {
  const base = `/${locale}/books/${book.id}`;
  const tabs: { id: BookTab; href: string }[] = [
    { id: "notes", href: base },
    { id: "characters", href: `${base}/characters` },
    { id: "quotes", href: `${base}/quotes` },
  ];
  return (
    <nav aria-label={dict.bookPage.tabsLabel} className="flex min-w-0 gap-0.5 min-[360px]:gap-1">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          // On an item's page its tab is an ancestor, not this page:
          // "true", styled the same as the open tab.
          aria-current={t.id === tab ? (level === "tab" ? "page" : "true") : undefined}
          className={indexTabClass}
        >
          {dict.bookPage.tabs[t.id]}
          {/* Something new in another tab: a stamp dot, named for screen
              readers. The open tab shows its marks instead. */}
          {t.id !== tab && news[t.id] > 0 && (
            <>
              <span aria-hidden className="ml-1.5 size-2 rounded-full bg-stamp" />
              <span className="sr-only"> ({dict.discussion.hasNews})</span>
            </>
          )}
        </Link>
      ))}
    </nav>
  );
}
