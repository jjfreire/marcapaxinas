"use client";

import { cn } from "cn";
import { Fragment, useEffect, useState } from "react";

// The form the stamps belong to (at the end of the vote's page), through
// `form=`: each stamp is one radio group across the cards, so the browser
// already moves a stamp to the last book it was put on.
export const STAMPS_FORM = "stamps";

// A book's row of stamps: round seals, dashed until you put one there
// (DESIGN.md: round only for seals, dashed for "stamp"), filled and a
// little tilted once it's on. The last tap wins (2026-12-13, the
// maintainer): putting a second stamp on a book takes the one it had
// off, so it's free for another book; the server still checks both rules.
export function StampRow({
  candidateId,
  values,
  mine,
  rowLabel,
  names,
}: {
  candidateId: string;
  values: number[];
  // The points of the stamp you already put on this book, if any.
  mine: number | null;
  rowLabel: string;
  // Each radio's name for screen readers, by points ("Selo de 3 puntos
  // para «…»"); the seal shows only the number.
  names: Record<number, string>;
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
                className="sr-only"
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

// A light note over the button while some stamps are unplaced ("Quédache
// 1 selo sen poñer"): you may vote with fewer, at least one (2026-12-13).
// Counted from the radios themselves, after every change (a stamp taken
// off by StampRow fires no event of its own) and after the form resets.
export function StampsLeft({
  values,
  placed,
  messages,
}: {
  values: number[];
  // What the server has: your saved stamps (the page keys this by them,
  // so a saved vote starts it again).
  placed: number[];
  // The note for each count left, already in the viewer's language.
  messages: Record<number, string>;
}) {
  const [left, setLeft] = useState(values.length - placed.length);
  useEffect(() => {
    const count = () =>
      setTimeout(() =>
        setLeft(
          values.filter((points) => !document.querySelector(`input[form="${STAMPS_FORM}"][name="p${points}"]:checked`))
            .length,
        ),
      );
    const form = document.getElementById(STAMPS_FORM);
    document.addEventListener("change", count);
    form?.addEventListener("reset", count);
    return () => {
      document.removeEventListener("change", count);
      form?.removeEventListener("reset", count);
    };
  }, [values]);
  return (
    <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
      {left > 0 ? messages[left] : null}
    </p>
  );
}
