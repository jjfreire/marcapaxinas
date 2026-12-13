"use client";

import { cn } from "cn";
import { type ReactNode, useEffect, useState } from "react";

// The way back stays in reach (2026-12-13, the maintainer): once a
// screen's title has scrolled away, a compact bar with "←" and the title
// shows at the top (on a book's pages, the "←" slides in beside the tabs,
// which already stick there). Watched with an IntersectionObserver, so
// nothing runs on scroll.
function useScrolledPast(id: string) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const target = document.getElementById(id);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) =>
      setPast(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [id]);
  return past;
}

// Fixed over the column, as wide as it, under the status bar of an
// installed app. Out of reach (invisible and inert, so neither screen
// readers nor the keyboard meet a second "←") while the title shows.
export function CompactBar({ watch, children }: { watch: string; children: ReactNode }) {
  const past = useScrolledPast(watch);
  return (
    <div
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
// content's width once `watch` has scrolled away.
export function ShowWhenPast({ watch, children }: { watch: string; children: ReactNode }) {
  const past = useScrolledPast(watch);
  return (
    <div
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
