import { Suspense } from "react";

import { Card, Skeleton, Title } from "@/components/ui";
import { currentMonth, listMembers } from "@/lib/data";
import { memberPage } from "@/lib/page";

import { BookForm } from "./book-form";

export default function NewBookPage() {
  return (
    <Suspense fallback={<Skeleton />}>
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
          <Card>
            <BookForm
              dict={{ book: dict.book, common: dict.common, units: dict.units }}
              locale={locale}
              unit={club.anchorUnit}
              defaultMonth={defaultMonth}
              members={members.map(({ id, name, avatar }) => ({ id, name, avatar }))}
            />
          </Card>
        </>
      );
    },
    { adminOnly: true },
  );
}
