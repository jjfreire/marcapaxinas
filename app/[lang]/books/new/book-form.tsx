"use client";

import { useActionState } from "react";

import { buttonClass, Field, inputClass } from "@/components/ui";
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
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="lang" value={locale} />
      <Field label={dict.book.title} error={fieldError("title")}>
        <input name="title" required maxLength={200} className={inputClass} />
      </Field>
      <Field label={dict.book.author} error={fieldError("author")}>
        <input name="author" required maxLength={200} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label={dict.book.month} error={fieldError("month")}>
          <input name="month" type="month" required defaultValue={defaultMonth} className={inputClass} />
        </Field>
        {unit === "percent" ? (
          <p className="self-end pb-2 text-sm text-muted">{dict.book.percentNote}</p>
        ) : (
          <Field label={dict.units[unit].length} error={fieldError("length")}>
            <input name="length" type="number" min={1} max={10000} required className={inputClass} />
          </Field>
        )}
      </div>
      <Field label={dict.book.pickedBy} error={fieldError("pickedBy")}>
        <select name="pickedBy" defaultValue="" className={inputClass}>
          <option value="">{dict.book.nobody}</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.avatar} {m.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={optional(dict.book.meetingAt)} error={fieldError("meetingAt")}>
        <input name="meetingAt" type="datetime-local" className={inputClass} />
      </Field>
      <Field label={optional(dict.book.meetingPlace)} error={fieldError("meetingPlace")}>
        <input name="meetingPlace" maxLength={200} className={inputClass} />
      </Field>
      {formError && <p className="text-sm text-accent">{formError}</p>}
      <button type="submit" disabled={pending} className={buttonClass}>
        {dict.book.submit}
      </button>
    </form>
  );
}
