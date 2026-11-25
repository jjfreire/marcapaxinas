// App-level building blocks on top of the shadcn/ui primitives in
// components/ui/.

import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";

export function Title({ children }: { children: ReactNode }) {
  return <h1 className="font-serif text-2xl font-semibold">{children}</h1>;
}

// A card whose content is padded; most screens are a stack of these.
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card>
      <CardContent className={className}>{children}</CardContent>
    </Card>
  );
}

// Label + control + optional hint and error. `id` ties the label to the
// control, so pass the same id to the control.
export function FormField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {hint && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

// Static placeholder for <Suspense> boundaries: no text, so it needs no
// dictionary and can be prerendered.
export function PageSkeleton() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 p-5" aria-hidden>
      <Skeleton className="h-8 w-40 rounded-lg" />
      <Skeleton className="h-40 rounded-2xl" />
    </div>
  );
}
