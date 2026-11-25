import "server-only";

import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { positionLabel } from "@/components/discussion";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import type { Book, Club } from "@/lib/data";
import { getBook, getProgress } from "@/lib/discussion";
import { memberPage } from "@/lib/page";

export type Tab = "notes" | "characters" | "quotes";

export type BookContext = {
  member: Member;
  club: Club;
  dict: Dictionary;
  locale: Locale;
  book: Book;
  progress: number;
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
    const progress = await getProgress(ctx.member.id, book.id);
    const full = { ...ctx, book, progress };
    return (
      <>
        <BookHeader {...full} />
        <Tabs book={book} tab={tab} dict={ctx.dict} locale={ctx.locale} />
        {await render(full)}
      </>
    );
  });
}

function BookHeader({ book, progress, dict, locale }: BookContext) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="font-serif text-2xl font-semibold leading-tight">{book.title}</h1>
      <p className="text-muted-foreground">{book.author}</p>
      <p className="flex flex-wrap items-center gap-x-2 text-sm">
        <span>
          {progress === 0
            ? dict.bookPage.notStarted
            : fmt(dict.bookPage.youAreAt, { position: positionLabel(dict, book.anchorUnit, progress) })}
        </span>
        <Link href={`/${locale}`} className={buttonVariants({ variant: "link", className: "h-auto px-0" })}>
          {dict.bookPage.updateProgress}
        </Link>
      </p>
    </header>
  );
}

function Tabs({ book, tab, dict, locale }: { book: Book; tab: Tab; dict: Dictionary; locale: Locale }) {
  const base = `/${locale}/books/${book.id}`;
  const tabs: { id: Tab; href: string }[] = [
    { id: "notes", href: base },
    { id: "characters", href: `${base}/characters` },
    { id: "quotes", href: `${base}/quotes` },
  ];
  return (
    <nav className="-mx-1 flex gap-1 border-b border-border">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === tab ? "page" : undefined}
          className="-mb-px inline-flex h-11 items-center border-b-2 border-transparent px-3 text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground"
        >
          {dict.bookPage.tabs[t.id]}
        </Link>
      ))}
    </nav>
  );
}
