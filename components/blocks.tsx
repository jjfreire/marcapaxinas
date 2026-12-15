// App-level building blocks on top of the shadcn/ui primitives in
// components/ui/.

import Link from "next/link";
import type React from "react";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

import { CompactBar } from "@/components/compact-bar";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";

// A page title on a 2px ink rule (DESIGN.md), with an optional aside on
// the right (a count, a link).
//
// `back`: the one way back on screens under a section (decided
// 2026-11-30), the same "←" as in a book's bar, left of the title.
export function Title({
  children,
  aside,
  back,
  barAside,
}: {
  children: ReactNode;
  aside?: ReactNode;
  back?: { href: string; label: string };
  // What the compact bar shows on the right, once the title has scrolled
  // away (a vote's "Votaron 3 de 7").
  barAside?: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b-2 border-foreground pb-1.5">
      <div className="flex min-w-0 items-start gap-1">
        {back && <BackLink {...back} />}
        <h1 className="min-w-0 font-serif text-[2rem] leading-tight font-bold break-words">{children}</h1>
      </div>
      {aside && <span className="text-sm text-muted-foreground">{aside}</span>}
      {back && (
        <CompactBar>
          <BackLink {...back} />
          {/* The h1 above already names the page for screen readers. */}
          <span aria-hidden className="min-w-0 flex-1 truncate font-serif text-lg font-bold">
            {children}
          </span>
          {barAside && <span className="shrink-0 text-sm text-muted-foreground">{barAside}</span>}
        </CompactBar>
      )}
    </div>
  );
}

// "←" in a 44px square, named for screen readers by where it goes
// ("Volver al club"). Pulled left so the arrow lines up with the text.
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-sm text-2xl hover:bg-muted active:bg-muted"
    >
      <span aria-hidden>←</span>
    </Link>
  );
}

// Small typed label, as on a library card: mono, uppercase, tracked.
export function Kicker({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`text-xs font-bold tracking-widest text-muted-foreground uppercase ${className}`}>
      {children}
    </span>
  );
}

// A position or state shown as stamped on the card ("CAP. 9").
export function StampText({ children, tilt = -3 }: { children: ReactNode; tilt?: number }) {
  return (
    <span
      className="inline-block rounded-sm border-[1.5px] border-stamp px-1.5 font-bold text-stamp uppercase motion-safe:rotate-(--tilt)"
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
// A section of a screen (Books, Club): a kicker for a heading and a rule
// that fills the row.
// `level` 3 when it sits inside another section.
export function Section({
  id,
  title,
  level = 2,
  children,
}: {
  id: string;
  title: string;
  level?: 2 | 3;
  children: ReactNode;
}) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <Heading id={id} className="flex items-center gap-3">
        <Kicker>{title}</Kicker>
        <span className="h-px flex-1 bg-rule" aria-hidden />
      </Heading>
      {children}
    </section>
  );
}

// For pages someone without a session can reach, and the error page.
export function Bare({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-4 py-10">
      <p className="text-sm font-bold tracking-widest text-muted-foreground uppercase">marcapaxinas</p>
      {children}
    </main>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 p-4" aria-hidden>
      <Skeleton className="h-8 w-40 rounded-md" />
      <Skeleton className="h-40 rounded-md" />
    </div>
  );
}
