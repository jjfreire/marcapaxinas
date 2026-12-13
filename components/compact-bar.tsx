"use client";

import { cn } from "cn";
import { type ReactNode, useEffect, useRef, useState } from "react";

// The way back stays in reach (2026-12-13, the maintainer): once a
// screen's title has scrolled away, a compact bar with "←" and the title
// shows at the top (on a book's pages, the "←" slides in beside the tabs,
// which already stick there). Watched with an IntersectionObserver, so
// nothing runs on scroll.
function useScrolledPast(find: (from: HTMLElement) => Element | null | undefined) {
  const from = useRef<HTMLDivElement>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    // Found from this element, never by id: Next keeps the page you just
    // left mounted but hidden, with a title of its own.
    const target = from.current && find(from.current);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) =>
      setPast(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [find]);
  return [from, past] as const;
}

// The title this bar stands for: the element it sits in (Title).
const parent = (from: HTMLElement) => from.parentElement;
// The book's header: right before the sticky bar this sits in.
const headerBeforeBar = (from: HTMLElement) => from.closest("[data-book-bar]")?.previousElementSibling;

// Fixed over the column, as wide as it, under the status bar of an
// installed app. Out of reach (invisible and inert, so neither screen
// readers nor the keyboard meet a second "←") while the title shows.
export function CompactBar({ children }: { children: ReactNode }) {
  const [from, past] = useScrolledPast(parent);
  return (
    <div
      ref={from}
      data-compact-bar
      inert={!past}
      className={cn(
        "fixed inset-x-0 top-0 z-20 bg-background pt-[env(safe-area-inset-top,0px)] transition-[translate,opacity,visibility] duration-150 motion-reduce:transition-none",
        past ? "visible translate-y-0 opacity-100" : "invisible -translate-y-full opacity-0",
      )}
    >
      <div className="mx-auto flex min-h-12 max-w-xl items-center gap-1 border-b-[1.5px] border-foreground px-4">
        {children}
      </div>
    </div>
  );
}

// Inline, for a bar that already sticks (a book's tabs): opens to its
// content's width once the book's header has scrolled away.
export function ShowWhenPastHeader({ children }: { children: ReactNode }) {
  const [from, past] = useScrolledPast(headerBeforeBar);
  return (
    <div
      ref={from}
      inert={!past}
      className={cn(
        "grid shrink-0 self-center transition-[grid-template-columns,opacity,visibility] duration-150 motion-reduce:transition-none",
        past ? "visible grid-cols-[1fr] opacity-100" : "invisible grid-cols-[0fr] opacity-0",
      )}
    >
      <div className="min-w-0 overflow-hidden pl-2.5">{children}</div>
    </div>
  );
}
