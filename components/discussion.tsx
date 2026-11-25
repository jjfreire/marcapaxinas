// Server-rendered pieces shared by the notes, characters and quotes tabs.

import { FormField } from "@/components/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Author } from "@/lib/discussion";
import { type AnchorUnit, formatPosition } from "@/lib/format";

export function positionLabel(dict: Dictionary, unit: AnchorUnit, n: number) {
  return n === 0 ? dict.discussion.beforeStart : formatPosition(dict, unit, n);
}

// Where to anchor what you write: from `min` up to your own progress,
// your progress by default (the safest choice).
export function PositionField({
  id,
  dict,
  unit,
  min,
  progress,
}: {
  id: string;
  dict: Dictionary;
  unit: AnchorUnit;
  min: number;
  progress: number;
}) {
  const options = Array.from({ length: progress - min + 1 }, (_, i) => min + i);
  return (
    <FormField id={id} label={dict.discussion.visibleFrom} hint={dict.discussion.visibleFromHint}>
      {unit === "chapter" && options.length <= 300 ? (
        <NativeSelect id={id} name="position" defaultValue={progress}>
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
          defaultValue={progress}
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
      <Input id={id} name="page" type="number" inputMode="numeric" min={1} max={10000} className="w-32" />
    </FormField>
  );
}

export function TextField({
  id,
  name,
  label,
  max,
  dict,
  defaultValue,
}: {
  id: string;
  name: string;
  label: string;
  max: number;
  dict: Dictionary;
  defaultValue?: string;
}) {
  return (
    <FormField
      id={id}
      label={label}
      hint={fmt(dict.discussion.formatting, { max: max.toLocaleString() })}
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
}: {
  author: Author;
  position: number;
  page?: number | null;
  createdAt: Date;
  editedAt?: Date | null;
  unit: AnchorUnit;
  dict: Dictionary;
  locale: Locale;
}) {
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(createdAt);
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
      <span className="font-medium text-foreground">
        {author.avatar} {author.name}
      </span>
      <span>{positionLabel(dict, unit, position)}</span>
      {page && <span>{fmt(dict.discussion.inTheirEdition, { page })}</span>}
      <span>
        {date}
        {editedAt && ` · ${dict.discussion.edited}`}
      </span>
    </p>
  );
}

// "There are 3 more ahead": only a number, never what they are.
export function Ahead({ count, dict }: { count: number; dict: Dictionary }) {
  if (count === 0) return null;
  return (
    <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-secondary-foreground">
      {count === 1 ? dict.discussion.aheadOne : fmt(dict.discussion.aheadOther, { count })}
    </p>
  );
}

// Edit (while the window lasts) and delete, for the author. Plain
// <details> and forms: no client JavaScript needed.
export function AuthorControls({
  dict,
  minutesLeft,
  editAction,
  deleteAction,
  textName,
  text,
  max,
  deleteHint,
}: {
  dict: Dictionary;
  minutesLeft: number;
  editAction: (formData: FormData) => Promise<void>;
  deleteAction: (formData: FormData) => Promise<void>;
  textName: string;
  text: string;
  max: number;
  deleteHint?: string;
}) {
  const summary =
    "inline-flex h-11 cursor-pointer list-none items-center rounded-lg px-3 text-sm text-muted-foreground hover:bg-muted [&::-webkit-details-marker]:hidden";
  return (
    <div className="flex flex-col gap-2">
      <div className="-ml-3 flex flex-wrap gap-1">
        {minutesLeft > 0 && (
          <details className="group w-full">
            <summary className={summary}>{dict.discussion.edit}</summary>
            <form action={editAction} className="flex flex-col gap-3 pl-3 pt-2">
              <p className="text-sm text-muted-foreground">
                {fmt(dict.discussion.editWindow, { minutes: minutesLeft })}
              </p>
              <Textarea
                name={textName}
                required
                maxLength={max}
                defaultValue={text}
                aria-label={dict.discussion.edit}
              />
              <Button type="submit" className="self-start">
                {dict.discussion.save}
              </Button>
            </form>
          </details>
        )}
        <details className="w-full">
          <summary className={summary}>{dict.discussion.delete}</summary>
          <form action={deleteAction} className="flex flex-col gap-3 pl-3 pt-2">
            {deleteHint && <p className="text-sm text-muted-foreground">{deleteHint}</p>}
            <Button type="submit" variant="destructive" className="self-start">
              {dict.discussion.confirmDelete}
            </Button>
          </form>
        </details>
      </div>
    </div>
  );
}
