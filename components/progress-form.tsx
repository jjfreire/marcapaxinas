// "¿Qué capítulo terminaste?": the reader's own progress on a book, on home
// and on the book's page (so a book marked finished by mistake can go back).
// Progress is the last position read, inclusive; the control asks what you
// finished, so a bookmark at the start of ch. 6 isn't taken as ch. 6 read
// (decided 2026-12-02).

import { setProgress } from "@/app/[lang]/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { UnlockForm } from "@/components/unlock-notice";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Book } from "@/lib/data";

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
  const hintId = `${id}-hint`;
  const chapters = book.anchorUnit === "chapter";
  const positions = Array.from({ length: book.length + 1 }, (_, n) => n);
  // "Ninguno todavía", "Cap. 1"… "Cap. 12 (el último: libro terminado)".
  const label = (n: number) =>
    n === 0 ? dict.home.progressNone : fmt(n === book.length ? dict.home.progressLast : dict.home.progressChapter, { n });

  return (
    // Moving forward may unlock what others wrote: the form shows the
    // notice setProgress returns (components/unlock-notice.tsx).
    <UnlockForm action={setProgress} memberId={memberId} className="flex flex-col gap-2">
      <input type="hidden" name="bookId" value={book.id} />
      <input type="hidden" name="lang" value={locale} />
      <label htmlFor={id} className="font-medium">
        {dict.home.progressQuestion[book.anchorUnit]}
      </label>
      <div className="flex gap-2">
        {chapters && book.length <= 300 ? (
          <NativeSelect id={id} name="position" defaultValue={mine} key={mine} aria-describedby={hintId}>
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
            aria-describedby={chapters ? hintId : undefined}
          />
        )}
        <Button type="submit">{dict.common.save}</Button>
      </div>
      {/* Where a bookmark sits is the next chapter to read, not one read. */}
      {chapters && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {dict.home.progressHint}
        </p>
      )}
    </UnlockForm>
  );
}
