import "server-only";

import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import type { BookTab } from "@/db/schema";
import { type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import type { Book, Club } from "@/lib/data";
import { renderNow } from "@/lib/data";
import { getBook, getReading } from "@/lib/discussion";
import { countNews, getVisits, sinceForPage } from "@/lib/news";
import { SeenMarker } from "@/components/seen-marker";
import { memberPage } from "@/lib/page";
import { BookHeader } from "@/components/book/header";
import { BookBar } from "@/components/book/nav";
import { effectiveProgress } from "@/lib/spoilers";

export type BookContext = {
  member: Member;
  club: Club;
  dict: Dictionary;
  locale: Locale;
  book: Book;
  // How far the viewer sees: their progress, or the whole book when they
  // chose to see it with spoilers (`peeking`).
  progress: number;
  // Joined and not left: only readers see the forms to write.
  isReader: boolean;
  peeking: boolean;
  // "New" marks (M5): what others wrote in this tab after `since` is new.
  // Null: the tab was never opened.
  since: Date | null;
};

// Whether something in this tab is new to the viewer: written by someone
// else after their last visit (or the tab was never opened).
export function isNewFor(
  ctx: Pick<BookContext, "member" | "since">,
  item: { author: { id: string }; createdAt: Date },
) {
  return item.author.id !== ctx.member.id && (ctx.since === null || item.createdAt > ctx.since);
}

// A tab's own page (its index: the chapters, the characters, the quotes)
// or one item under it (a chapter's notes, a character): level 3 of the
// book's tree (decided 2026-11-30).
export type Level = "tab" | "item";

// A book's page: title, where the viewer is, the sticky bar with the
// tabs, then `render`. Call it inside <Suspense>, like memberPage.
export function bookPage(
  bookId: string,
  tab: BookTab,
  render: (ctx: BookContext) => Promise<ReactNode> | ReactNode,
  { level = "tab" }: { level?: Level } = {},
) {
  return memberPage(async (ctx) => {
    const book = await getBook(bookId);
    if (!book) notFound();
    const [reading, visits, now] = await Promise.all([
      getReading(ctx.member.id, book.id),
      getVisits(ctx.member.id, book.id),
      renderNow(),
    ]);
    const full = {
      ...ctx,
      book,
      // Seeing it all is the same filter as having finished it, so every
      // query keeps its `position <= progress` rule unchanged.
      progress: effectiveProgress(book, reading),
      isReader: reading.isReader,
      peeking: reading.peeking,
      since: sinceForPage(
        visits.find((v) => v.tab === tab),
        now,
      ),
    };
    // Someone who doesn't read the book and has seen none of it gets the
    // choice (join, or see everything) instead of empty tabs.
    const back = { href: `/${ctx.locale}/books`, label: ctx.dict.bookPage.backToBooks };
    const nothingToShow = !full.isReader && !full.peeking && full.progress === 0;
    return (
      <>
        {/* The "←" always goes to Books, on every book page ("Up": the
            same target for the same screen); an item's page says where it
            sits with a crumb under the tabs instead (2026-11-30). */}
        <BookHeader {...full} back={back} />
        {!nothingToShow && (
          <>
            <BookBar
              book={book}
              tab={tab}
              level={level}
              news={await countNews(book.id, ctx.member.id, full.progress, visits)}
              dict={ctx.dict}
              locale={ctx.locale}
              back={back}
            />
            {await render(full)}
            {/* Only a tab's own page counts as a visit (its index: the
                chapters, the characters, the quotes): opening one chapter
                mustn't clear the marks on the others. */}
            {level === "tab" && <SeenMarker bookId={book.id} tab={tab} at={now.getTime()} />}
          </>
        )}
      </>
    );
  });
}
