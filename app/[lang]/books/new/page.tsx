import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { currentMonth, listMembers } from "@/lib/data";
import { memberPage } from "@/lib/page";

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
    async ({ club, dict, locale }) => {
      const [members, defaultMonth] = await Promise.all([listMembers(), currentMonth()]);
      return (
        <>
          <Title>{dict.book.newTitle}</Title>
          <Panel>
            <BookForm
              dict={{ book: dict.book, common: dict.common, units: dict.units }}
              locale={locale}
              unit={club.anchorUnit}
              defaultMonth={defaultMonth}
              members={members.map(({ id, name, avatar }) => ({ id, name, avatar }))}
            />
          </Panel>
        </>
      );
    },
    { adminOnly: true },
  );
}
