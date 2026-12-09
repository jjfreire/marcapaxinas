import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { currentMonth, listMembers } from "@/lib/data";
import { canAddBooks } from "@/lib/books";
import { meetingFormat, monthNames } from "@/lib/format";
import { memberPage } from "@/lib/page";

import { createBook } from "./actions";
import { BookForm } from "./book-form";

export default function NewBookPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewBook />
    </Suspense>
  );
}

function NewBook() {
  return memberPage(
    async ({ member, club, dict, locale }) => {
      if (!canAddBooks(member, club)) {
        return (
          <Panel>
            <p>{dict.common.forbidden}</p>
          </Panel>
        );
      }
      const [members, defaultMonth] = await Promise.all([listMembers(locale), currentMonth(club.timeZone)]);
      return (
        <>
          <Title back={{ href: `/${locale}/books?tab=club`, label: dict.bookPage.backToBooks }}>{dict.book.newTitle}</Title>
          <Panel>
            <BookForm
              action={createBook}
              submitLabel={dict.book.submit}
              dict={{ book: dict.book, common: dict.common, units: dict.units }}
              locale={locale}
              unit={club.anchorUnit}
              initial={{ month: defaultMonth }}
              members={members.map(({ id, name, avatar }) => ({ id, name, avatar }))}
              monthNames={monthNames(locale)}
              meetingFormat={meetingFormat(locale)}
              currentYear={Number(defaultMonth.slice(0, 4))}
            />
          </Panel>
        </>
      );
    },
  );
}
