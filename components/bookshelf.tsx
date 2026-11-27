"use client";

// The bookshelf (DESIGN.md, "Shelf / spines"): one shelf per year, each
// book a drawn spine. Tapping a spine pulls it out and shows its card
// under the shelf (a disclosure, one open at a time); "Ver como lista"
// shows the same books as ruled rows with the same cards. The cards are
// rendered on the server and arrive as nodes: this part only decides
// which one shows.

import { cn } from "cn";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Thermometer } from "@/components/thermometer";
import { Button } from "@/components/ui/button";

export type Spine = {
  id: string;
  // The whole name for screen readers: title, author, month (and whether
  // I read it, and the club's rating).
  name: string;
  title: string;
  author: string;
  // On the spine's label ("NOV"), and the month written out for the list.
  month: string;
  monthLong: string;
  // A second line on the label when the book's year isn't the shelf's
  // (my shelf: last year's book finished this year).
  year?: string;
  width: number;
  height: number;
  tone: "paper" | "card" | "ink";
  // A book I haven't read, on the club's shelf.
  quiet: boolean;
  rating?: { score: number; label: string; text: string };
};

export type YearShelfView = { year: string; label: string; spines: Spine[] };

export type BookshelfCopy = { listView: string; shelfView: string; close: string };

const tones = {
  paper: "bg-background text-foreground border-foreground",
  card: "bg-card text-card-foreground border-foreground",
  ink: "bg-foreground text-background border-foreground",
};

// Hatching of card and hatch (DESIGN.md "Not read yet"), with the card
// edge instead of ink: there, but quieter.
const quiet =
  "border-border text-foreground bg-[repeating-linear-gradient(135deg,var(--card)_0_5px,var(--hatch)_5px_10px)]";

export function Bookshelf({
  id,
  shelves,
  cards,
  copy,
}: {
  id: string;
  shelves: YearShelfView[];
  cards: Record<string, ReactNode>;
  copy: BookshelfCopy;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [asList, setAsList] = useState(false);
  // Where focus goes after a change: the card that opened, or the spine
  // (or row) it came from when it closes.
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (!target) return;
    const el = document.getElementById(target);
    if (!el) return;
    el.focus({ preventScroll: true });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [open, asList]);

  const toggle = (bookId: string) => {
    const next = open === bookId ? null : bookId;
    focusNext.current = next ? cardId(id, next) : null;
    setOpen(next);
  };
  const close = (bookId: string) => {
    focusNext.current = triggerId(id, bookId);
    setOpen(null);
  };

  const card = (bookId: string) => (
    <ShelfCard key={bookId} id={cardId(id, bookId)} shown={open === bookId} onClose={() => close(bookId)} copy={copy}>
      {cards[bookId]}
    </ShelfCard>
  );

  return (
    <div className="flex flex-col gap-4">
      <Button
        type="button"
        variant="link"
        className="self-start px-0"
        onClick={() => {
          if (open) focusNext.current = cardId(id, open);
          setAsList((v) => !v);
        }}
      >
        {asList ? copy.shelfView : copy.listView}
      </Button>
      {shelves.map((shelf) => (
        <section key={shelf.year} aria-label={shelf.label} className="flex flex-col gap-3">
          <h3 aria-hidden className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            {shelf.year}
          </h3>
          {asList ? (
            <ul className="border-t border-rule">
              {shelf.spines.map((s) => (
                <li key={s.id} className="border-b border-rule">
                  <button
                    type="button"
                    id={triggerId(id, s.id)}
                    aria-expanded={open === s.id}
                    aria-controls={cardId(id, s.id)}
                    onClick={() => toggle(s.id)}
                    className="flex min-h-11 w-full flex-col items-start gap-0.5 py-3 text-left"
                  >
                    <span className="text-xs text-muted-foreground uppercase">{s.monthLong}</span>
                    <span className="font-serif text-lg leading-snug font-bold">{s.title}</span>
                    <span className="italic">{s.author}</span>
                    {s.rating && (
                      <Thermometer score={s.rating.score} label={s.rating.label} text={s.rating.text} className="mt-1" />
                    )}
                  </button>
                  {card(s.id)}
                </li>
              ))}
            </ul>
          ) : (
            <>
              <div className="flex flex-col">
                {/* Scrolls sideways on a phone; room on top for the spine
                    that is pulled out. */}
                <ul className="-mx-4 flex items-end gap-1 overflow-x-auto px-4 pt-4">
                  {shelf.spines.map((s) => (
                    <li key={s.id} className="shrink-0">
                      <SpineButton
                        spine={s}
                        id={triggerId(id, s.id)}
                        controls={cardId(id, s.id)}
                        open={open === s.id}
                        onClick={() => toggle(s.id)}
                      />
                    </li>
                  ))}
                </ul>
                {/* The plank. */}
                <div aria-hidden className="h-2 rounded-sm bg-foreground" />
              </div>
              {shelf.spines.map((s) => card(s.id))}
            </>
          )}
        </section>
      ))}
    </div>
  );
}

function SpineButton({
  spine,
  id,
  controls,
  open,
  onClick,
}: {
  spine: Spine;
  id: string;
  controls: string;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      id={id}
      aria-label={spine.name}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onClick}
      style={{ width: spine.width, height: spine.height }}
      className={cn(
        "flex flex-col items-center gap-2 rounded-t-sm border-[1.5px] border-b-0 px-1 pt-2 pb-1.5",
        "transition-transform duration-150 ease-out motion-reduce:transition-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        spine.quiet ? quiet : tones[spine.tone],
        open && "-translate-y-3",
      )}
    >
      {spine.rating && (
        <span aria-hidden className="shrink-0">
          <Thermometer score={spine.rating.score} label="" vertical className="[&>span]:h-10" />
        </span>
      )}
      <span
        aria-hidden
        className={cn(
          "min-h-0 flex-1 overflow-hidden font-serif text-sm leading-none text-ellipsis whitespace-nowrap [writing-mode:vertical-rl]",
          spine.quiet ? "font-normal" : "font-bold",
        )}
      >
        {spine.title}
      </span>
      {/* The library label: the month in stamp, the one accent. */}
      <span
        aria-hidden
        className="flex w-full shrink-0 flex-col items-center rounded-[2px] border border-stamp bg-card py-0.5 text-xs leading-tight font-bold tracking-wider text-stamp uppercase"
      >
        <span>{spine.month}</span>
        {spine.year && <span>{spine.year}</span>}
      </span>
    </button>
  );
}

function ShelfCard({
  id,
  shown,
  onClose,
  copy,
  children,
}: {
  id: string;
  shown: boolean;
  onClose: () => void;
  copy: BookshelfCopy;
  children: ReactNode;
}) {
  // Always in the page (hidden while closed), so `aria-controls` points
  // at it.
  return (
    <div
      id={id}
      tabIndex={-1}
      hidden={!shown}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="flex flex-col gap-2 outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-150"
    >
      {children}
      <Button type="button" variant="link" className="self-start px-0 text-muted-foreground" onClick={onClose}>
        {copy.close}
      </Button>
    </div>
  );
}

const triggerId = (shelf: string, book: string) => `${shelf}-spine-${book}`;
const cardId = (shelf: string, book: string) => `${shelf}-card-${book}`;
