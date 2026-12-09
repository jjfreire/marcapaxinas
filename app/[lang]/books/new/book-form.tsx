"use client";

import { startTransition, useActionState } from "react";

import { FormField } from "@/components/blocks";
import { MeetingAtField } from "@/components/meeting-at-field";
import { MonthField } from "@/components/month-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { fmt, type Locale, messageFor } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { BookFormState } from "@/lib/books";
import type { AnchorUnit, MeetingFormat } from "@/lib/format";
import { fieldLimits } from "@/lib/limits";
import { shownName } from "@/lib/names";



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
  // A length too short is told by its field; the form says to look there.
  const formError = messageFor(state.error, {
    forbidden: dict.common.forbidden,
    notManager: dict.book.notManager,
    invalidForm: dict.common.invalidForm,
    lengthTooShort: dict.common.invalidForm,
    lengthTooShortAhead: dict.common.invalidForm,
  });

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
        <Input id="title" name="title" required maxLength={fieldLimits.title} defaultValue={initial.title} />
      </FormField>
      <FormField id="author" label={dict.book.author} error={fieldError("author")}>
        <Input id="author" name="author" required maxLength={fieldLimits.author} defaultValue={initial.author} />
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
              max={fieldLimits.bookLength}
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
              {m.avatar} {shownName(m.name, dict.common.formerMember)}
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
        <Input id="meetingPlace" name="meetingPlace" maxLength={fieldLimits.place} defaultValue={initial.meetingPlace ?? undefined} />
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
