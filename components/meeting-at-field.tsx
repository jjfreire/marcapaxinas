"use client";

import { useState } from "react";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { fmt } from "@/i18n/config";
import { formatMeetingWith, type MeetingFormat } from "@/lib/format";

const WALL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

// The native date and time picker speaks the phone's language, not the
// app's, so the chosen value is written out under it in the app's
// language ("Quedada: xoves, 29 de xaneiro, 20:00"), live as it changes.
// The words come from the server (`meetingFormat()`): browsers may not
// know Galician dates. Built from Field parts rather than FormField, which
// would replace the input's aria-describedby.
export function MeetingAtField({
  id = "meetingAt",
  label,
  preview,
  format,
  initial,
  error,
}: {
  // Also the field's name; vote deadlines use it too.
  id?: string;
  label: string;
  preview: string; // "Quedada: {date}"
  format: MeetingFormat;
  initial: string | undefined;
  error?: string;
}) {
  const [value, setValue] = useState(initial ?? "");
  const text = WALL_TIME.test(value) ? fmt(preview, { date: formatMeetingWith(format, value.slice(0, 16)) }) : "";
  const describedBy = [`${id}-preview`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        name={id}
        type="datetime-local"
        defaultValue={initial}
        onChange={(event) => setValue(event.currentTarget.value)}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
      />
      <p id={`${id}-preview`} aria-live="polite" className="text-sm text-muted-foreground empty:-mt-2">
        {text}
      </p>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}
