import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { Button, buttonVariants } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { canManageBook, countBookContent } from "@/lib/books";
import { currentMonth, listMembers } from "@/lib/data";
import { getBook } from "@/lib/discussion";
import { meetingFormat, monthNames } from "@/lib/format";
import { memberPage } from "@/lib/page";

import { BookForm } from "../../new/book-form";
import { deleteBook, editBook } from "./actions";

type Props = PageProps<"/[lang]/books/[id]/edit">;

export default function EditBookPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditBook params={params} />
    </Suspense>
  );
}

async function EditBook({ params }: Pick<Props, "params">) {
  const { id } = await params;
  return memberPage(async ({ member, dict, locale }) => {
    const book = await getBook(id);
    if (!book) notFound();
    if (!canManageBook(member, book)) {
      return (
        <Panel>
          <p>{dict.book.notManager}</p>
        </Panel>
      );
    }
    const [members, lost, thisMonth] = await Promise.all([
      listMembers(book.pickedBy),
      countBookContent(book.id),
      currentMonth(),
    ]);
    // Only what there is: no "0 quotes" lines.
    const kinds = (["notes", "quotes", "characters", "reflections"] as const).filter((kind) => lost[kind] > 0);
    return (
      <>
        <Link
          href={`/${locale}/books/${book.id}`}
          className="-mb-2 inline-flex h-11 items-center self-start text-sm text-primary"
        >
          ← {dict.book.back}
        </Link>
        <Title>{dict.book.editTitle}</Title>
        <Panel>
          <BookForm
            action={editBook.bind(null, book.id)}
            submitLabel={dict.common.save}
            editing
            dict={{ book: dict.book, common: dict.common, units: dict.units }}
            locale={locale}
            unit={book.anchorUnit}
            initial={{
              title: book.title,
              author: book.author,
              month: book.month,
              pickedBy: book.pickedBy,
              length: book.length,
              meetingAt: book.meetingAt,
              meetingPlace: book.meetingPlace,
            }}
            members={members.map(({ id, name, avatar }) => ({ id, name, avatar }))}
            monthNames={monthNames(locale)}
            meetingFormat={meetingFormat(locale)}
            currentYear={Number(thisMonth.slice(0, 4))}
          />
        </Panel>

        <Panel>
          {/* Asks once more before acting: it can't be undone. */}
          <details className="group">
            <summary
              className={cn(
                buttonVariants({ variant: "outline" }),
                "cursor-pointer list-none text-muted-foreground [&::-webkit-details-marker]:hidden",
              )}
            >
              {dict.book.delete}
              <ChevronDownIcon aria-hidden className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <form action={deleteBook} className="flex flex-col gap-3 pt-3">
              <input type="hidden" name="lang" value={locale} />
              <input type="hidden" name="bookId" value={book.id} />
              <p>{dict.book.deleteWarning}</p>
              {kinds.length === 0 ? (
                <p>{dict.book.nothingLost}</p>
              ) : (
                <>
                  <p>{dict.book.lostIntro}</p>
                  <ul className="flex flex-col text-sm">
                    {kinds.map((kind) => (
                      <li key={kind} className="border-b border-rule py-2">
                        {lostLine(dict, kind, lost[kind])}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {/* The point of no return: a solid fill, unlike the step before. */}
              <Button
                type="submit"
                variant="destructive"
                className="self-start bg-destructive text-background hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90"
              >
                {dict.book.confirmDelete}
              </Button>
            </form>
          </details>
        </Panel>
      </>
    );
  });
}

function lostLine(dict: Dictionary, kind: "notes" | "quotes" | "characters" | "reflections", count: number) {
  const copy = dict.book.lost[kind];
  return count === 1 ? copy.one : fmt(copy.other, { count });
}
