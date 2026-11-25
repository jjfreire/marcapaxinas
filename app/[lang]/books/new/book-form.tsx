"use client";

import { useActionState } from "react";

import { FormField } from "@/components/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { FormState } from "@/lib/forms";
import type { AnchorUnit } from "@/lib/format";

import { createBook } from "./actions";

export function BookForm({
  dict,
  locale,
  unit,
  defaultMonth,
  members,
}: {
  dict: Pick<Dictionary, "book" | "common" | "units">;
  locale: Locale;
  unit: AnchorUnit;
  defaultMonth: string;
  members: { id: string; name: string; avatar: string | null }[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(createBook, {});
  const fieldError = (name: string) => {
    const key = state.fields?.[name];
    return key ? dict.common[key] : undefined;
  };
  const optional = (label: string) => `${label} (${dict.book.optional})`;
  const formError =
    state.error === "forbidden" ? dict.common.forbidden : state.error && dict.common.invalidForm;

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="lang" value={locale} />
      <FormField id="title" label={dict.book.title} error={fieldError("title")}>
        <Input id="title" name="title" required maxLength={200} />
      </FormField>
      <FormField id="author" label={dict.book.author} error={fieldError("author")}>
        <Input id="author" name="author" required maxLength={200} />
      </FormField>
      <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
        <FormField id="month" label={dict.book.month} error={fieldError("month")}>
          <Input id="month" name="month" type="month" required defaultValue={defaultMonth} />
        </FormField>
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
            />
          </FormField>
        )}
      </div>
      <FormField id="pickedBy" label={dict.book.pickedBy} error={fieldError("pickedBy")}>
        <NativeSelect id="pickedBy" name="pickedBy" defaultValue="">
          <NativeSelectOption value="">{dict.book.nobody}</NativeSelectOption>
          {members.map((m) => (
            <NativeSelectOption key={m.id} value={m.id}>
              {m.avatar} {m.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="meetingAt" label={optional(dict.book.meetingAt)} error={fieldError("meetingAt")}>
        <Input id="meetingAt" name="meetingAt" type="datetime-local" />
      </FormField>
      <FormField
        id="meetingPlace"
        label={optional(dict.book.meetingPlace)}
        error={fieldError("meetingPlace")}
      >
        <Input id="meetingPlace" name="meetingPlace" maxLength={200} />
      </FormField>
      {formError && <p className="text-sm text-destructive">{formError}</p>}
      <Button type="submit" disabled={pending}>
        {dict.book.submit}
      </Button>
    </form>
  );
}
