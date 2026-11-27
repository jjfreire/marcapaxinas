"use client";

import { startTransition, useActionState, useState } from "react";

import { FormField } from "@/components/blocks";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { BookFormState } from "@/lib/books";
import type { AnchorUnit, MeetingFormat } from "@/lib/format";

import { MeetingAtField } from "./meeting-at-field";

export type BookFormValues = {
  title: string;
  author: string;
  month: string;
  pickedBy: string | null;
  length: number | null;
  meetingAt: string | null;
  meetingPlace: string | null;
};

// Adding and editing a book. When editing (`editing`), the unit is the
// book's own and can't change; the form says so instead of offering it.
export function BookForm({
  action,
  dict,
  locale,
  unit,
  initial,
  members,
  monthNames,
  meetingFormat,
  currentYear,
  submitLabel,
  editing = false,
}: {
  action: (prev: BookFormState, formData: FormData) => Promise<BookFormState>;
  dict: Pick<Dictionary, "book" | "common" | "units">;
  locale: Locale;
  unit: AnchorUnit;
  initial: Partial<BookFormValues>;
  members: { id: string; name: string; avatar: string | null }[];
  // Worded on the server (`monthNames()`, `meetingFormat()`): browsers may
  // lack Galician date names.
  monthNames: string[];
  meetingFormat: MeetingFormat;
  currentYear: number;
  submitLabel: string;
  editing?: boolean;
}) {
  const [state, formAction, pending] = useActionState<BookFormState, FormData>(action, {});
  const fieldError = (name: string) => {
    if (name === "length" && state.error === "lengthTooShort" && state.minLength) {
      return fmt(dict.book.lengthTooShort, { min: state.minLength });
    }
    if (name === "length" && state.error === "lengthTooShortAhead") return dict.book.lengthTooShortAhead;
    const key = state.fields?.[name];
    return key ? dict.common[key] : undefined;
  };
  const optional = (label: string) => `${label} (${dict.book.optional})`;
  const formError =
    state.error === "forbidden"
      ? dict.common.forbidden
      : state.error === "notManager"
        ? dict.book.notManager
        : state.error && dict.common.invalidForm;

  return (
    <form
      className="flex flex-col gap-5"
      autoComplete="off"
      // Not `action=`: React would reset the fields after an error, losing
      // what was typed. A success redirects anyway.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <input type="hidden" name="lang" value={locale} />
      <FormField id="title" label={dict.book.title} error={fieldError("title")}>
        <Input id="title" name="title" required maxLength={200} defaultValue={initial.title} />
      </FormField>
      <FormField id="author" label={dict.book.author} error={fieldError("author")}>
        <Input id="author" name="author" required maxLength={200} defaultValue={initial.author} />
      </FormField>
      <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
        <MonthField
          initial={initial.month ?? `${currentYear}-01`}
          names={monthNames}
          currentYear={currentYear}
          labels={dict.book}
          error={fieldError("month")}
        />
        {unit === "percent" ? (
          <p className="self-end pb-2 text-sm text-muted-foreground">{dict.book.percentNote}</p>
        ) : (
          <FormField id="length" label={dict.units[unit].length} error={fieldError("length")}>
            <Input
              id="length"
              name="length"
              type="number"
              inputMode="numeric"
              min={1}
              max={10000}
              required
              // MonthField's month/year selects + a Spanish "Número…" label match
              // Chromium's credit-card heuristic, which ignores `autocomplete="off"`.
              // A recognized transient HTML token overrides the field back to unknown.
              autoComplete="transaction-amount"
              defaultValue={initial.length ?? undefined}
            />
          </FormField>
        )}
      </div>
      {editing && (
        <p className="text-sm text-muted-foreground">
          {fmt(dict.book.unitFixed, { unit: dict.units[unit].name.toLocaleLowerCase(locale) })}
        </p>
      )}
      <FormField id="pickedBy" label={dict.book.pickedBy} error={fieldError("pickedBy")}>
        <NativeSelect id="pickedBy" name="pickedBy" defaultValue={initial.pickedBy ?? ""}>
          <NativeSelectOption value="">{dict.book.nobody}</NativeSelectOption>
          {members.map((m) => (
            <NativeSelectOption key={m.id} value={m.id}>
              {m.avatar} {m.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <MeetingAtField
        label={optional(dict.book.meetingAt)}
        preview={dict.book.meetingPreview}
        format={meetingFormat}
        initial={initial.meetingAt ?? undefined}
        error={fieldError("meetingAt")}
      />
      <FormField
        id="meetingPlace"
        label={optional(dict.book.meetingPlace)}
        error={fieldError("meetingPlace")}
      >
        <Input id="meetingPlace" name="meetingPlace" maxLength={200} defaultValue={initial.meetingPlace ?? undefined} />
      </FormField>
      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}

// Month and year as two selects in the app's language (the native month
// input speaks the phone's language and overflows on iOS). They post one
// `month=YYYY-MM`, the shape the actions validate.
export function MonthField({
  initial,
  names,
  currentYear,
  labels,
  error,
}: {
  initial: string;
  names: string[];
  currentYear: number;
  labels: { month: string; year: string };
  error?: string;
}) {
  const [year, setYear] = useState(initial.slice(0, 4));
  const [month, setMonth] = useState(initial.slice(5, 7));
  // Last year to two years ahead, plus the book's own year when editing.
  const bookYear = Number(initial.slice(0, 4));
  const years = [...new Set([currentYear - 1, currentYear, currentYear + 1, currentYear + 2, bookYear])].sort(
    (a, b) => a - b,
  );
  const invalid = error ? true : undefined;
  const describedBy = error ? "month-error" : undefined;
  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor="month">{labels.month}</FieldLabel>
      <div className="grid grid-cols-[3fr_2fr] gap-2">
        <NativeSelect
          id="month"
          value={month}
          onChange={(event) => setMonth(event.currentTarget.value)}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          {names.map((name, i) => {
            const value = String(i + 1).padStart(2, "0");
            return (
              <NativeSelectOption key={value} value={value}>
                {name}
              </NativeSelectOption>
            );
          })}
        </NativeSelect>
        <NativeSelect
          aria-label={labels.year}
          value={year}
          onChange={(event) => setYear(event.currentTarget.value)}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        >
          {years.map((y) => (
            <NativeSelectOption key={y} value={String(y)}>
              {y}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <input type="hidden" name="month" value={`${year}-${month}`} />
      {error && <FieldError id="month-error">{error}</FieldError>}
    </Field>
  );
}
