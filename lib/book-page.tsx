import "server-only";

import { cn } from "cn";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { StampText } from "@/components/blocks";
import { Button, buttonVariants } from "@/components/ui/button";
import { positionLabel } from "@/components/discussion";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { canManageBook } from "@/lib/books";
import type { Book, Club } from "@/lib/data";
import { getBook, getReading } from "@/lib/discussion";
import { memberPage } from "@/lib/page";
import { joinBook, leaveBook } from "@/app/[lang]/books/reading";

// Merged with cn: buttonVariants alone only concatenates, so the size's
// px-4 would beat px-0 and indent a link that wraps to its own line.
const headerLink = cn(buttonVariants({ variant: "link" }), "px-0 font-mono text-sm");

export type Tab = "notes" | "characters" | "quotes";

export type BookContext = {
  member: Member;
  club: Club;
  dict: Dictionary;
  locale: Locale;
  book: Book;
  progress: number;
  // Joined and not left: only readers see the forms to write.
  isReader: boolean;
};

// A book's page: title, where the viewer is, the tabs, then `render`.
// Call it inside <Suspense>, like memberPage.
export function bookPage(
  bookId: string,
  tab: Tab,
  render: (ctx: BookContext) => Promise<ReactNode> | ReactNode,
) {
  return memberPage(async (ctx) => {
    const book = await getBook(bookId);
    if (!book) notFound();
    const reading = await getReading(ctx.member.id, book.id);
    const full = { ...ctx, book, progress: reading.position, isReader: reading.isReader };
    return (
      <>
        <BookHeader {...full} />
        <Tabs book={book} tab={tab} dict={ctx.dict} locale={ctx.locale} />
        {await render(full)}
      </>
    );
  });
}

function BookHeader({ book, progress, isReader, member, dict, locale }: BookContext) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="font-serif text-[1.75rem] leading-tight font-bold">{book.title}</h1>
      <p className="italic">{book.author}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 font-mono text-sm">
        <span>
          {progress === 0 ? (
            dict.bookPage.notStarted
          ) : (
            <YouAreAt template={dict.bookPage.youAreAt}>
              <StampText>{positionLabel(dict, book.anchorUnit, progress)}</StampText>
            </YouAreAt>
          )}
        </span>
        <Link href={`/${locale}`} className={headerLink}>
          {dict.bookPage.updateProgress}
        </Link>
        {canManageBook(member, book) && (
          <Link
            href={`/${locale}/books/${book.id}/edit`}
            className={headerLink}
          >
            {dict.book.editLink}
          </Link>
        )}
      </p>
      {isReader ? (
        <form action={leaveBook}>
          <input type="hidden" name="bookId" value={book.id} />
          <Button type="submit" variant="link" className="px-0 font-mono text-sm text-muted-foreground">
            {dict.bookPage.leave}
          </Button>
        </form>
      ) : (
        <form action={joinBook} className="mt-2 flex flex-col items-start gap-2">
          <input type="hidden" name="bookId" value={book.id} />
          <p className="text-muted-foreground">{dict.bookPage.joinHint}</p>
          <Button type="submit" variant="stamp" size="lg">
            {dict.bookPage.join}
          </Button>
        </form>
      )}
    </header>
  );
}

// "Vas por: {position}" with the position as a node (a stamp).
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
function Tabs({ book, tab, dict, locale }: { book: Book; tab: Tab; dict: Dictionary; locale: Locale }) {
  const base = `/${locale}/books/${book.id}`;
  const tabs: { id: Tab; href: string }[] = [
    { id: "notes", href: base },
    { id: "characters", href: `${base}/characters` },
    { id: "quotes", href: `${base}/quotes` },
  ];
  return (
    <nav className="flex gap-1 border-b-[1.5px] border-foreground">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === tab ? "page" : undefined}
          className="-mb-[1.5px] inline-flex h-11 items-center rounded-t-md border-[1.5px] border-b-0 border-border px-3 font-mono text-sm font-bold text-muted-foreground uppercase hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground"
        >
          {dict.bookPage.tabs[t.id]}
        </Link>
      ))}
    </nav>
  );
}
