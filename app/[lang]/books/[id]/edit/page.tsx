import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { Confirm, ConfirmButton } from "@/components/confirm";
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
  return memberPage(async ({ member, club, dict, locale }) => {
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
      listMembers(locale, book.pickedBy),
      countBookContent(book.id),
      currentMonth(club.timeZone),
    ]);
    // Only what there is: no "0 quotes" lines.
    const kinds = (["notes", "quotes", "characters", "reflections"] as const).filter((kind) => lost[kind] > 0);
    return (
      <>
        <Title back={{ href: `/${locale}/books/${book.id}`, label: dict.book.back }}>{dict.book.editTitle}</Title>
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
          {/* Asks once more, saying what goes with it: it can't be undone. */}
          <Confirm
            tone="danger"
            trigger={dict.book.delete}
            cancel={dict.common.cancel}
            warning={
              <div className="flex w-full flex-col gap-3">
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
              </div>
            }
          >
            <form action={deleteBook}>
              <input type="hidden" name="lang" value={locale} />
              <input type="hidden" name="bookId" value={book.id} />
              <ConfirmButton tone="danger">{dict.book.confirmDelete}</ConfirmButton>
            </form>
          </Confirm>
        </Panel>
      </>
    );
  });
}

function lostLine(dict: Dictionary, kind: "notes" | "quotes" | "characters" | "reflections", count: number) {
  const copy = dict.book.lost[kind];
  return count === 1 ? copy.one : fmt(copy.other, { count });
}
