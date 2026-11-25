// Small shared building blocks. Plain functions and class names, no
// component library.

import type { ReactNode } from "react";

export const inputClass =
  "w-full rounded-lg border border-line bg-card px-3 py-2 text-base text-ink outline-none focus:border-accent aria-invalid:border-accent";

export const buttonClass =
  "inline-flex items-center justify-center rounded-lg bg-accent px-4 py-2 font-medium text-accent-ink disabled:opacity-60";

export const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-line bg-card px-4 py-2 font-medium text-ink disabled:opacity-60";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-card p-5 ${className}`}>
      {children}
    </section>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <h1 className="font-serif text-2xl font-semibold">{children}</h1>;
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="text-sm text-muted">{hint}</span>}
      {error && <span className="text-sm text-accent">{error}</span>}
    </label>
  );
}

// Static placeholder for <Suspense> boundaries: no text, so it needs no
// dictionary and can be prerendered.
export function Skeleton() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 p-5" aria-hidden>
      <div className="h-8 w-40 animate-pulse rounded-lg bg-line" />
      <div className="h-40 animate-pulse rounded-2xl bg-line" />
    </div>
  );
}
