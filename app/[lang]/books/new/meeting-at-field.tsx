"use client";

import { useState } from "react";

import { FormField } from "@/components/blocks";
import { Input } from "@/components/ui/input";
import { formatMeetingWith, type MeetingFormat } from "@/lib/format";

const WALL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

// The native date and time picker speaks the phone's language, not the
// app's, so the chosen value is written out under it in the app's
// language ("xoves, 29 de xaneiro, 20:00"), live as it changes. The words
// come from the server (`meetingFormat()`): browsers may not know
// Galician dates.
export function MeetingAtField({
  label,
  format,
  initial,
  error,
}: {
  label: string;
  format: MeetingFormat;
  initial: string | undefined;
  error?: string;
}) {
  const [value, setValue] = useState(initial ?? "");
  const text = WALL_TIME.test(value) ? formatMeetingWith(format, value.slice(0, 16)) : "";
  return (
    <div className="flex flex-col gap-1.5">
      <FormField id="meetingAt" label={label} error={error}>
        <Input
          id="meetingAt"
          name="meetingAt"
          type="datetime-local"
          defaultValue={initial}
          onChange={(event) => setValue(event.currentTarget.value)}
        />
      </FormField>
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {text}
      </p>
    </div>
  );
}
