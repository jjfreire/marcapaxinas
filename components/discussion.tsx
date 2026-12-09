// Server-rendered pieces shared by the notes, characters and quotes tabs.

import type { ReactNode } from "react";

import type { AuthorControlsCopy } from "@/components/author-controls";
import { FormField } from "@/components/blocks";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Author } from "@/lib/discussion";
import { shownName } from "@/lib/names";
import { type AnchorUnit, formatPosition, type Plural, plural } from "@/lib/format";
import { fieldLimits } from "@/lib/limits";

export function positionLabel(dict: Dictionary, unit: AnchorUnit, n: number) {
  return n === 0 ? dict.discussion.beforeStart : formatPosition(dict, unit, n);
}

// Where to anchor what you write: from `min` up to your own progress,
// your progress by default (the safest choice); a chapter's own page
// passes its position as `defaultValue`.
export function PositionField({
  id,
  dict,
  unit,
  min,
  progress,
  defaultValue = progress,
}: {
  id: string;
  dict: Dictionary;
  unit: AnchorUnit;
  min: number;
  progress: number;
  defaultValue?: number;
}) {
  const options = Array.from({ length: progress - min + 1 }, (_, i) => min + i);
  return (
    <FormField id={id} label={dict.discussion.visibleFrom} hint={dict.discussion.visibleFromHint}>
      {unit === "chapter" && options.length <= 300 ? (
        <NativeSelect id={id} name="position" defaultValue={defaultValue}>
          {options.map((n) => (
            <NativeSelectOption key={n} value={n}>
              {n === progress
                ? fmt(dict.discussion.whereYouAre, { position: positionLabel(dict, unit, n) })
                : positionLabel(dict, unit, n)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : (
        <Input
          id={id}
          name="position"
          type="number"
          inputMode="numeric"
          min={min}
          max={progress}
          defaultValue={defaultValue}
          required
        />
      )}
    </FormField>
  );
}

// Optional page in the author's own edition, when anchoring by chapter.
export function PageField({ id, dict }: { id: string; dict: Dictionary }) {
  return (
    <FormField id={id} label={dict.discussion.pageInEdition} hint={dict.discussion.pageHint}>
      <Input id={id} name="page" type="number" inputMode="numeric" min={1} max={fieldLimits.bookLength} className="w-32" />
    </FormField>
  );
}

export function TextField({
  id,
  name,
  label,
  max,
  dict,
  locale,
  defaultValue,
}: {
  id: string;
  name: string;
  label: string;
  max: number;
  dict: Dictionary;
  locale: Locale;
  defaultValue?: string;
}) {
  return (
    <FormField
      id={id}
      label={label}
      // In the reader's language: "2000" in gl/es, "2,000" in en.
      hint={fmt(dict.discussion.formatting, { max: max.toLocaleString(locale) })}
    >
      <Textarea id={id} name={name} required maxLength={max} defaultValue={defaultValue} />
    </FormField>
  );
}

export function Byline({
  author,
  position,
  page,
  createdAt,
  editedAt,
  unit,
  dict,
  locale,
  showPosition = true,
  isNew = false,
  id,
}: {
  // Lets the note it belongs to be named by it (`aria-labelledby`).
  id?: string;
  author: Author;
  // Written by someone else since the viewer last opened this tab (M5).
  isNew?: boolean;
  position: number;
  // False under a heading that already says the position.
  showPosition?: boolean;
  page?: number | null;
  createdAt: Date;
  editedAt?: Date | null;
  unit: AnchorUnit;
  dict: Dictionary;
  locale: Locale;
}) {
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(createdAt);
  return (
    <p id={id} className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
      <span className="font-bold text-foreground">
        {author.avatar} {shownName(author.name, dict.common.formerMember)}
      </span>
      {/* Commas, not "·": DESIGN.md. */}
      <span>
        {[
          showPosition && positionLabel(dict, unit, position),
          page && fmt(dict.discussion.inTheirEdition, { page }),
          editedAt ? `${date} (${dict.discussion.edited})` : date,
        ]
          .filter(Boolean)
          .join(", ")}
      </span>
      {/* Last, so a screen reader doesn't hear it as part of the name. */}
      {isNew && <NewMark dict={dict} />}
    </p>
  );
}

// "Novedad": something others wrote since the viewer's last visit to the
// tab, in stamp red like everything that's for you.
export function NewMark({ dict }: { dict: Dictionary }) {
  return <span className="text-xs font-bold tracking-widest text-stamp uppercase">{dict.discussion.newMark}</span>;
}

// "There are 3 more notes ahead": only a number, never what they are.
// `one` and `other` are the strings for that kind of thing; `heading`
// adds the stamped "not there yet" label (DESIGN.md, ahead marker).
export function Ahead({ count, copy, heading }: { count: number; copy: Plural; heading?: string }) {
  if (count === 0) return null;
  return <AheadMarker heading={heading}>{plural(copy, count)}</AheadMarker>;
}

export function AheadMarker({ heading, children }: { heading?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border-2 border-dashed border-stamp px-4 py-4 text-center motion-safe:-rotate-1">
      {heading && <p className="text-xs font-bold tracking-widest text-stamp uppercase">{heading}</p>}
      <p>{children}</p>
    </div>
  );
}

// The copy for AuthorControls, in the reader's language.
export function authorCopy(
  dict: Dictionary,
  locale: Locale,
  { minutesLeft, max, deleteHint }: { minutesLeft: number; max: number; deleteHint?: string },
): AuthorControlsCopy {
  const d = dict.discussion;
  return {
    edit: fmt(d.editShort, { minutes: minutesLeft }),
    editLabel: d.edit,
    editHint: fmt(d.formatting, { max: max.toLocaleString(locale) }),
    editWindow: fmt(d.editWindow, { minutes: minutesLeft }),
    save: d.save,
    delete: d.delete,
    confirmDelete: d.confirmDelete,
    deleteHint,
    deleteWarning: d.deleteWarning,
    cancel: dict.common.cancel,
    errors: { saveFailed: d.saveFailed, editExpired: d.editExpired, notAllowed: d.notAllowed },
  };
}
