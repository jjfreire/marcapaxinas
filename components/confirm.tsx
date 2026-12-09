import { cn } from "cn";
import type { ReactNode } from "react";

import { CancelButton } from "@/app/[lang]/club/cancel-button";
import { Button, buttonVariants } from "@/components/ui/button";

// A two-step action (DESIGN.md, "Two-step actions"), on <details> so it
// works before the page's script has loaded: the trigger opens a dashed
// box that says what happens, with the real button and "Cancel".
// `danger` is for what can't be undone and destroys or removes something
// (red trigger, red box, solid red button); `neutral` is for what can't
// be taken back but destroys nothing (ending a vote's phase early,
// revealing ratings).
export type Tone = "danger" | "neutral";

// The box and the confirming button, also for the two-step actions that
// run on the client (deleting your own note in AuthorControls).
export const confirmBoxClass = (tone: Tone) =>
  cn(
    "flex flex-col items-start gap-3 rounded-md border-2 border-dashed p-3",
    tone === "danger" ? "border-destructive" : "border-muted-foreground",
  );
export const confirmButtonClass = (tone: Tone) =>
  cn(
    "h-auto min-h-11 py-2 whitespace-normal",
    tone === "danger" &&
      "bg-destructive text-background hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90",
  );

export function Confirm({
  tone,
  trigger,
  triggerLabel,
  warning,
  cancel,
  quiet = false,
  className,
  children,
}: {
  tone: Tone;
  trigger: ReactNode;
  // The trigger's name for screen readers, when the label alone is vague
  // ("Quitar del club" → "Quitar del club a Carlos").
  triggerLabel?: string;
  // What happens: a sentence, or more (the lists of what a book loses).
  // Left out when the line above the trigger already says it (the
  // actions under their own heading, in "Me" and a vote's "Manage").
  warning?: ReactNode;
  cancel: string;
  // A text trigger, for actions that sit under each item of a list (each
  // note's "Borrar", each suggestion's "Retirar"): a row of red buttons
  // would shout. Red text when `danger`.
  quiet?: boolean;
  className?: string;
  // The form with the confirming button (`ConfirmButton`).
  children: ReactNode;
}) {
  return (
    <details className={cn("group/confirm", className)}>
      <summary
        aria-label={triggerLabel}
        className={cn(
          quiet
            ? cn(buttonVariants({ variant: "link" }), "px-0", tone === "danger" ? "text-destructive" : "text-muted-foreground")
            : buttonVariants({ variant: tone === "danger" ? "destructive" : "outline" }),
          "h-auto min-h-11 cursor-pointer list-none py-2 whitespace-normal [&::-webkit-details-marker]:hidden",
        )}
      >
        {trigger}
      </summary>
      {/* Fades in and slides 4px, like the shelf's card; the class only
          applies while open, so it runs every time it opens. */}
      <div
        className={cn(
          "mt-3",
          confirmBoxClass(tone),
          "group-open/confirm:motion-safe:animate-in group-open/confirm:motion-safe:fade-in group-open/confirm:motion-safe:slide-in-from-top-1 group-open/confirm:motion-safe:duration-150",
        )}
      >
        {typeof warning === "string" ? <p className="break-words">{warning}</p> : warning}
        <div className="flex flex-wrap items-center gap-3">
          {children}
          <CancelButton label={cancel} />
        </div>
      </div>
    </details>
  );
}

// The point of no return: a solid fill, unlike the trigger before it.
// `form` names the form it submits when that form sits in the warning
// (merging a character: the target's select is part of what it says).
export function ConfirmButton({
  tone,
  label,
  form,
  children,
}: {
  tone: Tone;
  label?: string;
  form?: string;
  children: ReactNode;
}) {
  return (
    <Button
      type="submit"
      form={form}
      aria-label={label}
      className={confirmButtonClass(tone)}
    >
      {children}
    </Button>
  );
}
