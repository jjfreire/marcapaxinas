// App-level building blocks on top of the shadcn/ui primitives in
// components/ui/.

import type React from "react";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";

// A page title on a 2px ink rule (DESIGN.md), with an optional aside on
// the right (a count, a link).
export function Title({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b-2 border-foreground pb-1.5">
      <h1 className="font-serif text-[1.75rem] leading-tight font-bold">{children}</h1>
      {aside && <span className="font-mono text-sm text-muted-foreground">{aside}</span>}
    </div>
  );
}

// Small typed label, as on a library card: mono, uppercase, tracked.
export function Kicker({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`font-mono text-xs font-bold tracking-widest text-muted-foreground uppercase ${className}`}>
      {children}
    </span>
  );
}

// A position or state shown as stamped on the card ("CAP. 9").
export function StampText({ children, tilt = -3 }: { children: ReactNode; tilt?: number }) {
  return (
    <span
      className="inline-block rounded-sm border-[1.5px] border-stamp px-1.5 font-mono font-bold text-stamp uppercase motion-safe:rotate-(--tilt)"
      style={{ "--tilt": `${tilt}deg` } as React.CSSProperties}
    >
      {children}
    </span>
  );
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
// control, so pass the same id to the control; the hint and the error are
// tied to it with aria-describedby, so screen readers read them too.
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
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        "aria-describedby": describedBy || undefined,
        "aria-invalid": error ? true : undefined,
      })
    : children;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {control}
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}

// Static placeholder for <Suspense> boundaries: no text, so it needs no
// dictionary and can be prerendered.
export function PageSkeleton() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 p-4" aria-hidden>
      <Skeleton className="h-8 w-40 rounded-md" />
      <Skeleton className="h-40 rounded-md" />
    </div>
  );
}
