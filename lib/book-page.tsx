import "server-only";

import { cn } from "cn";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { BackLink, StampText } from "@/components/blocks";
import { ClothStrip } from "@/components/cloth";
import { MeetingLine } from "@/components/meeting-line";
import { ProgressForm } from "@/components/progress-form";
import { ProgressToggle } from "@/components/progress-toggle";
import { ReadingButton } from "@/components/reading-button";
import { buttonVariants } from "@/components/ui/button";
import { fmt, type Locale } from "@/i18n/config";
import { formatPosition } from "@/lib/format";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { canManageBook } from "@/lib/books";
import type { Book, Club } from "@/lib/data";
import { renderNow } from "@/lib/data";
import { getBook, getReading } from "@/lib/discussion";
import { countNews, getVisits, sinceForPage } from "@/lib/news";
import { SeenMarker } from "@/components/seen-marker";
import { memberPage } from "@/lib/page";

// Merged with cn: buttonVariants alone only concatenates, so the size's
// px-4 would beat px-0 and indent a link that wraps to its own line.
const headerLink = cn(buttonVariants({ variant: "link" }), "px-0 text-sm");

export type Tab = "notes" | "characters" | "quotes";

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
  tab: Tab,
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
      progress: reading.peeking ? book.length : reading.position,
      isReader: reading.isReader,
      peeking: reading.peeking,
      since: sinceForPage(
        visits.find((v) => v.tab === tab),
        now,
      ),
    };
    // Someone who doesn't read the book and has seen none of it gets the
    // choice (join, or see everything) instead of empty tabs.
    const nothingToShow = !full.isReader && !full.peeking && full.progress === 0;
    return (
      <>
        {/* The "←" always goes to Books, on every book page ("Up": the
            same target for the same screen); an item's page says where it
            sits with a crumb under the tabs instead (2026-11-30). */}
        <BookHeader {...full} back={{ href: `/${ctx.locale}/books`, label: ctx.dict.bookPage.backToBooks }} />
        {!nothingToShow && (
          <>
            <BookBar
              book={book}
              tab={tab}
              level={level}
              news={await countNews(book.id, ctx.member.id, full.progress, visits)}
              dict={ctx.dict}
              locale={ctx.locale}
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

// One 44px row that sticks to the top: the tabs, on the ink line (the
// way back is next to the title, 2026-11-30). Paper behind it so the page doesn't show through. Its height
// is covered by `scroll-padding-top` on <html> (globals.css), so focus
// and anchors land below it.
function BookBar({
  book,
  tab,
  level,
  news,
  dict,
  locale,
}: {
  book: Book;
  tab: Tab;
  level: Level;
  news: Record<Tab, number>;
  dict: Dictionary;
  locale: Locale;
}) {
  return (
    <div className="sticky top-[env(safe-area-inset-top,0px)] z-10 -mx-4 flex items-end border-b-[1.5px] border-foreground bg-background px-4">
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

function BookHeader({
  book,
  progress,
  isReader,
  peeking,
  member,
  club,
  dict,
  locale,
  back,
}: BookContext & { back: { href: string; label: string } }) {
  const lineClass = "mt-1 flex flex-wrap items-center gap-x-3 text-sm";
  const line = (
    <>
      {/* Always rendered, so screen readers announce it when it fills
          in after confirming (the panel that had the focus is gone). */}
      <span role="status" className={peeking ? "font-bold" : "sr-only"}>
        {peeking ? dict.bookPage.peeking : ""}
      </span>
      {!peeking && (isReader || progress > 0) && (
        <span>
          {progress === 0 ? (
            dict.bookPage.notStarted
          ) : progress >= book.length ? (
            // Same stamp as Books and the timeline: finished, or read up to
            // a position ("Has leído hasta el CAP. 9", decided 2026-12-02).
            <StampText>{dict.home.finished}</StampText>
          ) : (
            <YouAreAt template={dict.bookPage.youAreAt[book.anchorUnit]}>
              <StampText>{formatPosition(dict, book.anchorUnit, progress)}</StampText>
            </YouAreAt>
          )}
        </span>
      )}
    </>
  );
  const editLink = canManageBook(member, book) && (
    <Link href={`/${locale}/books/${book.id}/edit`} className={headerLink}>
      {dict.book.editLink}
    </Link>
  );
  return (
    // "←" left of the title, as on every screen below a section (decided
    // 2026-11-30); the lines under it start where the title does.
    <header className="flex flex-col gap-1">
      <div className="flex items-start gap-1">
        <BackLink {...back} />
        <div className="flex min-w-0 gap-2.5">
          {/* The book's binding cloth as a spine's edge beside its title
              and author, as on its spine on the shelf. */}
          <ClothStrip cloth={book.cloth} className="my-1 w-1.5 self-stretch" />
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="min-w-0 font-serif text-[1.75rem] leading-tight font-bold break-words">{book.title}</h1>
            <p className="italic">{book.author}</p>
          </div>
        </div>
      </div>
      {/* The lines under it start where the title does: past the ←
          (2.375rem), the edge and its gap. */}
      <div className="flex flex-col gap-1 pl-[3.375rem]">
      {/* The meetup, where its notifications lead (2026-11-30). */}
      <MeetingLine book={book} timeZone={club.timeZone} dict={dict} locale={locale} />
      {/* Two rows by topic: my progress (and, here too, the way to change
          it: a finished book leaves home, and one marked finished by
          mistake has to be able to go back), then what I can do with the
          book. */}
      {isReader ? (
        <ProgressToggle
          line={line}
          label={dict.bookPage.updateProgress}
          className={lineClass}
          buttonClassName={cn(headerLink, "cursor-pointer")}
        >
          <ProgressForm book={book} mine={progress} dict={dict} locale={locale} memberId={member.id} />
        </ProgressToggle>
      ) : (
        <p className={lineClass}>{line}</p>
      )}
      {isReader ? (
        <div className="flex flex-wrap items-center gap-x-4">
          {editLink}
          <ReadingButton bookId={book.id} mode="leave" label={dict.bookPage.leave} />
        </div>
      ) : peeking ? (
        <div className="flex flex-wrap items-center gap-x-4">
          {editLink}
          <ReadingButton bookId={book.id} mode="unpeek" label={dict.bookPage.unpeek} />
          <ReadingButton bookId={book.id} mode="join" label={dict.bookPage.join} />
        </div>
      ) : (
        <>
          {editLink && <div>{editLink}</div>}
          <NotReading bookId={book.id} dict={dict} />
        </>
      )}
      </div>
    </header>
  );
}

// For someone who doesn't read the book: join it (spoiler-safe, up to
// their progress) or, after confirming here, see all of it with spoilers.
function NotReading({ bookId, dict }: { bookId: string; dict: Dictionary }) {
  return (
    <section aria-labelledby="not-reading" className="mt-3 flex flex-col gap-3 rounded-md border border-border bg-card p-4">
      <h2 id="not-reading" className="font-serif text-lg font-bold">
        {dict.bookPage.notReadingTitle}
      </h2>
      <p>{dict.bookPage.notReadingHint}</p>
      <div className="flex flex-col items-start gap-3">
        <ReadingButton bookId={bookId} mode="join" label={dict.bookPage.join} />
        <details className="group w-full">
          <summary className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            {dict.bookPage.peek}
          </summary>
          <div className="mt-3 flex flex-col items-start gap-3 rounded-md border-2 border-dashed border-stamp p-3">
            <p>{dict.bookPage.peekWarning}</p>
            <ReadingButton bookId={bookId} mode="peek" label={dict.bookPage.peekConfirm} />
          </div>
        </details>
      </div>
    </section>
  );
}

// "Has leído hasta el {position}" with the position as a node (a stamp).
function YouAreAt({ template, children }: { template: string; children: ReactNode }) {
  const [before, after = ""] = template.split("{position}");
  return (
    <>
      {before}
      {children}
      {after}
    </>
  );
}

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
  tab: Tab;
  level: Level;
  news: Record<Tab, number>;
  dict: Dictionary;
  locale: Locale;
}) {
  const base = `/${locale}/books/${book.id}`;
  const tabs: { id: Tab; href: string }[] = [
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
          className="inline-flex h-11 shrink-0 items-center rounded-t-md whitespace-nowrap border-[1.5px] border-b-0 border-border px-2 text-sm font-bold min-[360px]:px-3 text-muted-foreground uppercase hover:text-foreground [&[aria-current]]:-mb-[1.5px] [&[aria-current]]:border-foreground [&[aria-current]]:bg-card [&[aria-current]]:text-foreground"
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
