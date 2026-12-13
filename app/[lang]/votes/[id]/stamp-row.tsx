"use client";

import { cn } from "cn";
import { Fragment, useEffect, useRef, useState } from "react";

import { useComposePending } from "@/components/compose-form";
import { Button, buttonVariants } from "@/components/ui/button";

// The form the stamps belong to (at the end of the vote's page), through
// `form=`: each stamp is one radio group across the cards, so the browser
// already moves a stamp to the last book it was put on.
export const STAMPS_FORM = "stamps";

// A book's row of stamps: round seals, dashed until you put one there
// (DESIGN.md: round only for seals, dashed for "stamp"), filled and a
// little tilted once it's on. The last tap wins (2026-12-13, the
// maintainer): putting a second stamp on a book takes the one it had
// off, so it's free for another book; the server still checks both rules.
// Tapping a seal that's on takes it off (you may vote with fewer):
// radios don't do that by themselves, so whether it was on is noted just
// before the tap (or Space) and undone after the click.
const wasOn = (input: HTMLInputElement) => {
  input.dataset.wasOn = String(input.checked);
};
export function StampRow({
  candidateId,
  values,
  mine,
  rowLabel,
  names,
  hintId,
}: {
  candidateId: string;
  values: number[];
  // The points of the stamp you already put on this book, if any.
  mine: number | null;
  rowLabel: string;
  // Each radio's name for screen readers, by points ("Selo de 3 puntos
  // para «…»"); the seal shows only the number.
  names: Record<number, string>;
  // The keyboard hint for screen readers (arrows move, Space takes off).
  hintId: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-bold tracking-widest text-muted-foreground uppercase">{rowLabel}</span>
      <div className="flex items-center gap-2">
        {values.map((points) => {
          const id = `stamp-${points}-${candidateId}`;
          return (
            <Fragment key={points}>
              <input
                type="radio"
                form={STAMPS_FORM}
                name={`p${points}`}
                value={candidateId}
                id={id}
                defaultChecked={mine === points}
                aria-label={names[points]}
                aria-describedby={hintId}
                className="sr-only"
                onKeyDown={(event) => {
                  if (event.key === " ") wasOn(event.currentTarget);
                }}
                onClick={(event) => {
                  const input = event.currentTarget;
                  if (input.dataset.wasOn === "true") {
                    input.checked = false;
                    // For StampsSubmit, which reads the stamps on every change.
                    input.dispatchEvent(new Event("change", { bubbles: true }));
                  }
                  delete input.dataset.wasOn;
                }}
                onChange={(event) => {
                  // This book's other stamp, if it had one, comes off.
                  const others = document.querySelectorAll<HTMLInputElement>(
                    `input[form="${STAMPS_FORM}"][value="${candidateId}"]`,
                  );
                  for (const other of others) if (other !== event.currentTarget) other.checked = false;
                }}
              />
              {/* The seal you tap; the radio before it carries the name. */}
              <label
                htmlFor={id}
                aria-hidden
                onPointerDown={(event) => {
                  const input = event.currentTarget.previousElementSibling;
                  if (input instanceof HTMLInputElement) wasOn(input);
                }}
                className={cn(
                  "inline-flex size-11 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-stamp font-bold text-stamp tabular-nums select-none",
                  "[input:checked+&]:border-solid [input:checked+&]:bg-stamp [input:checked+&]:text-stamp-foreground motion-safe:[input:checked+&]:-rotate-6",
                  "[input:focus-visible+&]:ring-3 [input:focus-visible+&]:ring-ring/50",
                )}
              >
                {points}
              </label>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

// The end of the stamps form: a light note while some stamps are
// unplaced ("Quédache 1 selo sen poñer": you may vote with fewer, at
// least one, 2026-12-13) and the button, only while there's something
// to save (2026-12-13, the maintainer: a "Change my vote" button always
// there read as if there were changes waiting). Before your first vote,
// "Votar"; after it, "Gardar os cambios" once your stamps differ from
// the saved ones, gone again if you put them back.
// Read from the radios themselves: on mount (the browser may restore
// them on back/forward), after every change (a stamp taken off by
// StampRow fires no event of its own) and after the form resets. The
// note's region stays in the page while empty, so its next text is
// announced.
export function StampsSubmit({
  values,
  saved,
  labels,
  savedNote,
  messages,
}: {
  values: number[];
  // Your saved stamps, points → book (the page keys this by them, so a
  // saved vote starts it again).
  saved: Record<number, string>;
  labels: { cast: string; save: string };
  // "Voto gardado. Podes cambialo ata o peche.", while nothing changed;
  // focused after saving, since the button that had focus goes away.
  savedNote: string;
  // The note for each count left, already in the viewer's language.
  messages: Record<number, string>;
}) {
  const pending = useComposePending();
  const savedRef = useRef<HTMLParagraphElement>(null);
  const voted = Object.keys(saved).length > 0;
  const [current, setCurrent] = useState<Record<number, string>>(saved);
  useEffect(() => {
    const read = () =>
      setTimeout(() => {
        const now: Record<number, string> = {};
        for (const points of values) {
          const on = document.querySelector<HTMLInputElement>(`input[form="${STAMPS_FORM}"][name="p${points}"]:checked`);
          if (on) now[points] = on.value;
        }
        setCurrent(now);
      });
    const form = document.getElementById(STAMPS_FORM);
    read();
    // Just saved: this mounted again with the new stamps (the page's key).
    if (justSaved) {
      justSaved = false;
      savedRef.current?.focus();
    }
    document.addEventListener("change", read);
    form?.addEventListener("reset", read);
    return () => {
      document.removeEventListener("change", read);
      form?.removeEventListener("reset", read);
    };
  }, [values]);
  const left = values.filter((points) => !current[points]).length;
  const changed = values.some((points) => current[points] !== saved[points]);
  const open = !voted || changed;
  return (
    <>
      {voted && !changed && (
        <p ref={savedRef} tabIndex={-1} className="text-sm outline-none">
          {savedNote}
        </p>
      )}
      <p aria-live="polite" className={open && left > 0 ? "text-sm text-muted-foreground" : "sr-only"}>
        {open && left > 0 ? messages[left] : null}
      </p>
      {open && (
        <Button
          type="submit"
          disabled={pending}
          className={submitClass}
          onClick={() => {
            justSaved = true;
          }}
        >
          {voted ? labels.save : labels.cast}
        </Button>
      )}
      {/* Without JS nothing tells a change apart: the button is always there. */}
      {voted && (
        <noscript>
          <button type="submit" className={cn(buttonVariants(), submitClass)}>
            {labels.save}
          </button>
        </noscript>
      )}
    </>
  );
}

// Set by the button, read once by the next mount: focus the saved note.
let justSaved = false;

const submitClass = "h-auto min-h-11 self-start py-2 whitespace-normal";
