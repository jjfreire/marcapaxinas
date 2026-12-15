// The top of a book's page (bookPage in lib/book-page.tsx): the title,
// where you are in it, the meetup and, for someone who doesn't read it,
// the choice to join or see it all.

import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BackLink, Section, StampText } from "@/components/blocks";
import { ClothStrip } from "@/components/cloth";
import { MeetingLine } from "@/components/meeting-line";
import { ProgressForm } from "@/components/progress-form";
import { ProgressToggle } from "@/components/progress-toggle";
import { ReadingButton } from "@/components/reading-button";
import { Timeline } from "@/components/timeline";
import { buttonVariants } from "@/components/ui/button";
import { formatPosition, plural } from "@/lib/format";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { canManageBook } from "@/lib/books";
import { readersByBook } from "@/lib/data";
import type { BookContext } from "@/lib/book-page";

// Merged with cn: buttonVariants alone only concatenates, so the size's
// px-4 would beat px-0 and indent a link that wraps to its own line.
const headerLink = cn(buttonVariants({ variant: "link" }), "px-0 text-sm");

export function BookHeader({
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
    <>
    {/* "←" left of the title, as on every screen below a section (decided
        2026-11-30); the lines under it start where the title does. */}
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
        editLink && <div>{editLink}</div>
      )}
      </div>
    </header>
    {/* Full width, under the title block: not a card (cards are books). */}
    {!isReader && !peeking && <NotReading book={book} me={member.id} dict={dict} locale={locale} />}
    </>
  );
}

// For someone who doesn't read the book: who does and where they are
// (progress, not content: no spoilers), joining (the one loud control),
// and, quietly and after confirming, seeing all of it with spoilers.
async function NotReading({
  book,
  me,
  dict,
  locale,
}: {
  book: BookContext["book"];
  me: string;
  dict: Dictionary;
  locale: string;
}) {
  const readers = (await readersByBook([book.id], locale)).get(book.id) ?? [];
  return (
    <section aria-labelledby="not-reading" className="flex flex-col gap-3">
      <h2 id="not-reading" className="font-serif text-lg font-bold">
        {dict.bookPage.notReadingTitle}
      </h2>
      <p>{dict.bookPage.notReadingHint}</p>
      <ReadingButton bookId={book.id} mode="join" label={dict.bookPage.join} />
      <div className="mt-4">
        <Section id="not-reading-readers" level={3} title={readers.length > 0 ? plural(dict.shelf.readers, readers.length) : dict.shelf.readersNone}>
          {readers.length > 0 && (
            <div className="pt-3">
              <Timeline unit={book.anchorUnit} length={book.length} readers={readers} me={me} dict={dict} showDetails />
            </div>
          )}
        </Section>
      </div>
      <details className="group mt-6 w-full">
        <summary
          className={cn(
            buttonVariants({ variant: "link" }),
            "h-auto min-h-11 cursor-pointer list-none gap-1 px-0 text-muted-foreground [&::-webkit-details-marker]:hidden",
          )}
        >
          {dict.bookPage.peek}
          {/* It opens a box that asks first: a chevron says so. */}
          <ChevronDownIcon
            aria-hidden
            className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="mt-1 flex flex-col items-start gap-3 rounded-md border-2 border-dashed border-stamp p-3">
          <p>{dict.bookPage.peekWarning}</p>
          <ReadingButton bookId={book.id} mode="peek" label={dict.bookPage.peekConfirm} />
        </div>
      </details>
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
