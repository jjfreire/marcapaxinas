"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

// The book's compact bar: it sticks to the top with CSS; this only tells
// it whether the header above has scrolled away (`data-away`), so the
// short title shows when the big one is gone. An IntersectionObserver on
// the element just before the bar, no scroll listener.
export function BookBar({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const header = ref.current?.previousElementSibling;
    if (!header) return;
    const observer = new IntersectionObserver(([entry]) => {
      // Gone above the viewport, not below it.
      setAway(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-away={away || undefined}
      className="group/bar sticky top-[env(safe-area-inset-top,0px)] z-10 -mx-4 flex flex-col bg-background px-4"
    >
      {children}
    </div>
  );
}
