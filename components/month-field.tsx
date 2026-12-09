"use client";

import { useState } from "react";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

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
