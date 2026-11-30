// "Llevo leído hasta…": the reader's own progress on a book, on home and on
// the book's page (so a book marked finished by mistake can go back).

import { setProgress } from "@/app/[lang]/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { UnlockForm } from "@/components/unlock-notice";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Book } from "@/lib/data";
import { formatPosition } from "@/lib/format";

export function ProgressForm({
  book,
  mine,
  dict,
  locale,
  memberId,
}: {
  book: Pick<Book, "id" | "anchorUnit" | "length">;
  mine: number;
  dict: Dictionary;
  locale: Locale;
  memberId: string;
}) {
  const id = `position-${book.id}`;
  const positions = Array.from({ length: book.length + 1 }, (_, n) => n);
  const label = (n: number) =>
    n === 0
      ? dict.home.notStarted
      : n === book.length
        ? `${formatPosition(dict, book.anchorUnit, n)} (${dict.home.finished})`
        : formatPosition(dict, book.anchorUnit, n);

  return (
    // Moving forward may unlock what others wrote: the form shows the
    // notice setProgress returns (components/unlock-notice.tsx).
    <UnlockForm action={setProgress} memberId={memberId} className="flex flex-col gap-2">
      <input type="hidden" name="bookId" value={book.id} />
      <input type="hidden" name="lang" value={locale} />
      <label htmlFor={id} className="font-medium">
        {dict.home.myProgress}
      </label>
      <div className="flex gap-2">
        {book.anchorUnit === "chapter" && book.length <= 300 ? (
          <NativeSelect id={id} name="position" defaultValue={mine} key={mine}>
            {positions.map((n) => (
              <NativeSelectOption key={n} value={n}>
                {label(n)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <Input
            id={id}
            name="position"
            type="number"
            inputMode="numeric"
            min={0}
            max={book.length}
            defaultValue={mine}
            key={mine}
          />
        )}
        <Button type="submit">{dict.common.save}</Button>
      </div>
    </UnlockForm>
  );
}
