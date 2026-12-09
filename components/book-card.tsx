import type { ReactNode } from "react";

import { Kicker } from "@/components/blocks";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { formatMonth, plural } from "@/lib/format";
import { shownName } from "@/lib/names";

// A book's checkout card (DESIGN.md), on Home and on a pulled-out spine
// in Books: a 1px edge and a stacked-cards edge under it, as if more
// cards were in the drawer.
export const checkoutCardClass =
  "flex flex-col gap-3 rounded-md border border-border bg-card p-4 text-card-foreground shadow-[0_3px_0_-1px_var(--card),0_3px_0_0_var(--border),0_6px_0_-1px_var(--card),0_6px_0_0_var(--border)]";

// The card's head: month and picker, title, author, and the stamp-red
// rule. `strip`: something above it (the book's cloth).
export function BookCardHeader({
  book,
  titleId,
  pickerName,
  strip,
  dict,
  locale,
}: {
  book: { title: string; author: string; month: string };
  titleId: string;
  pickerName: string | null;
  strip?: ReactNode;
  dict: Dictionary;
  locale: Locale;
}) {
  return (
    <header className="flex flex-col gap-1">
      {strip}
      <p className="flex flex-wrap justify-between gap-x-4">
        <Kicker>{formatMonth(locale, book.month)}</Kicker>
        {pickerName !== null && (
          <Kicker>{fmt(dict.home.pickedBy, { name: shownName(pickerName, dict.common.formerMember) })}</Kicker>
        )}
      </p>
      <h3 id={titleId} className="font-serif text-2xl leading-tight font-bold">
        {book.title}
      </h3>
      <p className="italic">{book.author}</p>
      <div className="mt-1 h-0.5 bg-stamp" aria-hidden />
    </header>
  );
}

// "No readers yet", "1 reader", "3 readers".
export function readerCount(dict: Dictionary, count: number) {
  return count === 0 ? dict.shelf.readersNone : plural(dict.shelf.readers, count);
}
