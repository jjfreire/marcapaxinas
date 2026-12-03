"use client";

// The bookshelf (DESIGN.md, "Shelf / spines"): one shelf per year, each
// book a drawn spine. Tapping a spine pulls it out and shows its card
// under the shelf (a disclosure, one open at a time); "Ver como lista"
// shows the same books as ruled rows with the same cards. The cards are
// rendered on the server and arrive as nodes: this part only decides
// which one shows.

import { cn } from "cn";
import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

import { type Cloth, clothClass, clothEdge } from "@/components/cloth";
import { RatingBar, SpineRatingBar } from "@/components/rating-bar";
import { Button } from "@/components/ui/button";
import { GHOST_THIN, GHOST_WIDE, ghostLayout } from "@/lib/shelf-ghosts";
import { shelfCardTitleId } from "@/lib/shelf-ids";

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
  // Its binding cloth (stored, stable).
  cloth: Cloth;
  // A book I haven't read, on the club's shelf.
  quiet: boolean;
  rating?: { score: number; label: string; text: string };
};

// `ghosts`: the months still to come this year as short labels, newest
// first like the spines (only on the club's shelf, in this year's row).
export type YearShelfView = { year: string; label: string; spines: Spine[]; ghosts?: string[] };

export type BookshelfCopy = { listView: string; shelfView: string; close: string };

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
  // From md up, a year's spines wrap into rows that fit the column, each
  // on its own plank; on a phone they stay one row that scrolls sideways.
  const box = useRef<HTMLDivElement>(null);
  const [rowWidth, setRowWidth] = useState<number | null>(null);
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    const target = refocus.current;
    refocus.current = null;
    if (target) document.getElementById(target)?.focus({ preventScroll: true });
  }, [rowWidth]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wide = window.matchMedia("(min-width: 48rem)");
    let wasWide: boolean | null = null;
    const measure = () => {
      // Crossing 48rem swaps the layout and its spine buttons: focus the
      // same id again once it has rendered.
      const active = document.activeElement;
      if (wasWide !== null && wasWide !== wide.matches && active?.id && el.contains(active)) refocus.current = active.id;
      wasWide = wide.matches;
      setRowWidth(wide.matches ? el.clientWidth : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    wide.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", measure);
    };
  }, []);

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

  // Escape on the open spine (or row) puts the book back too.
  const onTriggerKey = (bookId: string) => (e: KeyboardEvent) => {
    if (e.key === "Escape" && open === bookId) close(bookId);
  };

  const spineRow = (row: Item[]) =>
    row.map((item) => {
      if (item.kind === "ghost") return <Ghost key={item.id} month={item.month} thin={item.thin} />;
      const s = item.spine;
      return (
        <li key={s.id} className="shrink-0">
          <SpineButton
            spine={s}
            id={triggerId(id, s.id)}
            controls={cardId(id, s.id)}
            open={open === s.id}
            onClick={() => toggle(s.id)}
            onKeyDown={onTriggerKey(s.id)}
          />
        </li>
      );
    });

  const card = (bookId: string) => (
    <ShelfCard
      key={bookId}
      id={cardId(id, bookId)}
      titleId={shelfCardTitleId(bookId)}
      shown={open === bookId}
      onClose={() => close(bookId)}
      copy={copy}
    >
      {cards[bookId]}
    </ShelfCard>
  );

  return (
    <div ref={box} className="flex flex-col gap-4">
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
        <div key={shelf.year} className="flex flex-col gap-3">
          <h3 aria-hidden className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            {shelf.year}
          </h3>
          {asList ? (
            <div role="region" aria-label={shelf.label}>
            <ul className="border-t border-rule">
              {shelf.spines.map((s) => (
                <li key={s.id} className="border-b border-rule">
                  <button
                    type="button"
                    id={triggerId(id, s.id)}
                    aria-expanded={open === s.id}
                    aria-controls={cardId(id, s.id)}
                    onClick={() => toggle(s.id)}
                    onKeyDown={onTriggerKey(s.id)}
                    className="flex min-h-11 w-full flex-col items-start gap-0.5 py-3 text-left"
                  >
                    <span className="text-xs text-muted-foreground uppercase">{s.monthLong}</span>
                    <span className="font-serif text-lg leading-snug font-bold">{s.title}</span>
                    <span className="italic">{s.author}</span>
                    {s.rating && (
                      <RatingBar score={s.rating.score} label={s.rating.label} text={s.rating.text} className="mt-1" />
                    )}
                  </button>
                  {card(s.id)}
                </li>
              ))}
            </ul>
            </div>
          ) : (
            <>
              {rowWidth === null ? (
                // A phone: one row that scrolls sideways, focusable so a
                // keyboard can scroll it too. Room on top for the spine
                // that is pulled out.
                <div className="flex flex-col">
                  <div
                    role="region"
                    aria-label={shelf.label}
                    tabIndex={0}
                    className="-mx-4 overflow-x-auto px-4 pt-4 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring"
                  >
                    <ul className="flex w-max items-end gap-1">{spineRow(items(shelf, null))}</ul>
                  </div>
                  <div aria-hidden className="h-2 rounded-sm bg-foreground" />
                </div>
              ) : (
                <div role="region" aria-label={shelf.label} className="flex flex-col gap-2">
                  {rows(items(shelf, rowWidth), rowWidth).map((row) => (
                    <div key={row[0].id} className="flex flex-col">
                      <ul className="flex items-end gap-1 pt-4">{spineRow(row)}</ul>
                      <div aria-hidden className="h-2 rounded-sm bg-foreground" />
                    </div>
                  ))}
                </div>
              )}
              {shelf.spines.map((s) => card(s.id))}
            </>
          )}
        </div>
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
  onKeyDown,
}: {
  spine: Spine;
  id: string;
  controls: string;
  open: boolean;
  onClick: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  return (
    <button
      type="button"
      id={id}
      aria-label={spine.name}
      aria-expanded={open}
      aria-controls={controls}
      data-cloth={spine.quiet ? undefined : spine.cloth}
      onClick={onClick}
      onKeyDown={onKeyDown}
      style={{ width: spine.width, height: spine.height }}
      className={cn(
        "flex flex-col items-center rounded-t-sm border-[1.5px] border-b-0 pb-1",
        "transition-transform duration-150 ease-out motion-reduce:transition-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        spine.quiet ? quiet : [clothClass[spine.cloth], clothEdge],
        open && "-translate-y-3",
      )}
    >
      {/* The library sticker on top: the club's rating as ten boxes, no
          number (the shelf is for comparing at a glance; the number is in
          the card, and in the spine's name). The same room is kept without
          a rating, so the bands line up along the shelf. */}
      <span aria-hidden className="flex h-[18px] w-full shrink-0 items-center px-0.5">
        {spine.rating && <SpineRatingBar score={spine.rating.score} />}
      </span>
      <Band quiet={spine.quiet} />
      {/* The title, then the author whole or not at all: the column wraps,
          so an author that doesn't fit under the title moves to a second
          column, out of the clipped box (the spine's name still says it,
          and the card shows it). The empty first item makes the first
          column as wide as the spine, so nothing of the second peeks in.
          No padding across: the clip is at the padding edge. */}
      <span aria-hidden className="flex min-h-0 w-full flex-1 flex-col flex-wrap items-center gap-x-1.5 overflow-hidden py-1">
        <span className="h-0 w-full shrink-0" />
        <SpineTitle title={spine.title} quiet={spine.quiet} />
        <span
          data-spine-author
          className="mt-auto shrink-0 pt-1.5 text-xs leading-none whitespace-nowrap italic [writing-mode:vertical-rl]"
        >
          {spine.author}
        </span>
      </span>
      <Band quiet={spine.quiet} low />
      {/* The library label: the month in stamp, the one accent. Tighter on
          narrow spines, so four-letter months ("SEPT", "MAIO", "XUÑO") fit. */}
      <span
        aria-hidden
        data-month-label
        className={cn(
          "mt-1 flex shrink-0 flex-col items-center rounded-[2px] border border-stamp bg-card py-0.5 text-xs leading-tight font-bold whitespace-nowrap text-stamp uppercase",
          spine.width < 52 ? "w-full tracking-tight" : "w-[calc(100%-6px)] tracking-wider",
        )}
      >
        <span>{spine.month}</span>
        {spine.year && <span>{spine.year}</span>}
      </span>
    </button>
  );
}

// The title, vertical, in up to two columns, then an ellipsis. Not with
// `line-clamp`: it needs `display: -webkit-box`, which WebKit (every
// browser on iOS) always lays out horizontally, whatever `writing-mode`
// says. So the box is two lines wide (`2lh`) and clips the rest (a third
// column, or a word longer than the spine), and once the fonts are in,
// the title is shortened word by word until it fits with "…" (before
// that, or without script, it's only clipped).
function SpineTitle({ title, quiet }: { title: string; quiet: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(title);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    const fit = () => {
      if (!live) return;
      // Measure on the text node React rendered, then hand React the result.
      const text = el.firstChild;
      if (!(text instanceof Text)) return;
      const fits = (s: string) => {
        text.nodeValue = s;
        // 1px for rounding: Chrome can report a scrollHeight a pixel over
        // a box that holds its text.
        return el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1;
      };
      const result = fits(title) ? title : ellipsize(title, fits);
      text.nodeValue = result;
      setShown(result);
    };
    fit();
    document.fonts?.ready.then(fit);
    return () => {
      live = false;
    };
  }, [title]);
  return (
    <span
      ref={ref}
      data-spine-title
      className={cn(
        // `2lh` across the spine: the third column is clipped.
        "h-max max-h-full max-w-[2lh] shrink-0 overflow-hidden font-serif leading-[1.15] [writing-mode:vertical-rl]",
        quiet ? "font-normal" : "font-bold",
        // Long titles a step smaller before they're cut (12px at least).
        title.length > 24 ? "text-xs" : "text-sm",
      )}
    >
      {shown}
    </span>
  );
}

// The longest start of `title` that `fits` with "…": whole words when at
// least one fits, else letters.
function ellipsize(title: string, fits: (s: string) => boolean): string {
  const longest = (parts: string[], join: string) => {
    let lo = 0;
    let hi = parts.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(`${parts.slice(0, mid).join(join).trimEnd()}…`)) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const words = title.split(/\s+/);
  const n = longest(words, " ");
  if (n > 0) return `${words.slice(0, n).join(" ")}…`;
  const letters = Array.from(title);
  return `${letters.slice(0, Math.max(1, longest(letters, ""))).join("")}…`;
}

// A cloth binding's raised band, drawn flat: a 1.5px rule and a 1px rule
// 2px from it, in the spine's text colour (the edge colour on a quiet
// spine). `low` mirrors it for the foot.
function Band({ quiet, low = false }: { quiet: boolean; low?: boolean }) {
  const colour = quiet ? "border-border" : "border-current";
  return (
    <span aria-hidden className={cn("relative h-1.5 w-full shrink-0", low ? "border-t-[1.5px]" : "border-b-[1.5px]", colour)}>
      <span className={cn("absolute inset-x-0", low ? "top-0.5 border-t" : "bottom-0.5 border-b", colour)} />
    </span>
  );
}

function ShelfCard({
  id,
  titleId,
  shown,
  onClose,
  copy,
  children,
}: {
  id: string;
  titleId: string;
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
      role="region"
      aria-labelledby={titleId}
      tabIndex={-1}
      hidden={!shown}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      // Focus lands here when the book comes out: a visible ring, also
      // after a tap, so you see where you are.
      className="flex flex-col gap-2 rounded-md outline-none focus:outline-2 focus:outline-offset-4 focus:outline-solid focus:outline-ring motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-150"
    >
      {children}
      <Button type="button" variant="link" className="self-start px-0 text-muted-foreground" onClick={onClose}>
        {copy.close}
      </Button>
    </div>
  );
}

// A month still to come, drawn as an empty place on the shelf (decided
// 2026-12-02): a dashed outline at the base height, the thinnest spine's
// width with the month muted at its foot, or thin (24px, no label) on a
// phone and wherever the wide ones don't fit beside the first book.
// Decorative only: hidden from screen readers, never focusable, no
// interaction.
function Ghost({ month, thin }: { month: string; thin: boolean }) {
  return (
    <li aria-hidden data-ghost={thin ? "thin" : "wide"} className="shrink-0">
      <span
        style={{ width: thin ? GHOST_THIN : GHOST_WIDE, height: 192 }}
        className="flex flex-col items-center justify-end rounded-t-sm border-2 border-b-0 border-dashed border-border pb-1"
      >
        {!thin && (
          <span className="w-full rounded-[2px] border border-border py-0.5 text-center text-xs leading-tight font-bold tracking-tight whitespace-nowrap text-muted-foreground uppercase">
            {month}
          </span>
        )}
      </span>
    </li>
  );
}

type Item =
  | { kind: "spine"; id: string; width: number; spine: Spine }
  | { kind: "ghost"; id: string; width: number; month: string; thin: boolean };

// What stands on a year's shelf, left to right: the months to come, then
// the books, newest first. The empty places never make a row of their own
// (lib/shelf-ghosts.ts): `width` is the row's (null on a phone).
function items(shelf: YearShelfView, width: number | null): Item[] {
  const ghosts = shelf.ghosts ?? [];
  const { keep, thin } = ghostLayout(ghosts.length, shelf.spines[0]?.width ?? 0, width);
  return [
    ...ghosts.slice(ghosts.length - keep).map(
      (month): Item => ({ kind: "ghost", id: `ghost-${month}`, width: thin ? GHOST_THIN : GHOST_WIDE, month, thin }),
    ),
    ...shelf.spines.map((spine): Item => ({ kind: "spine", id: spine.id, width: spine.width, spine })),
  ];
}

// Spines into rows that fit `width` (4px between spines).
function rows<T extends { width: number }>(spines: T[], width: number): T[][] {
  const out: T[][] = [];
  let used = 0;
  for (const s of spines) {
    const need = s.width + (used > 0 ? 4 : 0);
    if (out.length === 0 || used + need > width) {
      out.push([s]);
      used = s.width;
    } else {
      out[out.length - 1].push(s);
      used += need;
    }
  }
  return out;
}

const triggerId = (shelf: string, book: string) => `${shelf}-spine-${book}`;
const cardId = (shelf: string, book: string) => `${shelf}-card-${book}`;
