"use client";

import { useEffect } from "react";

// Moves the focus where the reader was sent, so keyboard and screen reader
// users carry on from there instead of from the top of the page. Render it
// with a `key` that changes with `n` and `note`.
// - After "show more" (`?n=40#t21`): the first new note.
// - With `note` (`?note=<id>`: the note you just posted, or the thread a
//   reply notification is about): that thread, with a short highlight.
export function FocusHash({ note }: { note?: string }) {
  useEffect(() => {
    if (note) {
      // Next keeps the pages you left mounted but hidden: take the one
      // that shows.
      const el = [...document.querySelectorAll<HTMLElement>(`[data-note="${CSS.escape(note)}"]`)].find((e) =>
        e.checkVisibility(),
      );
      if (!el) return;
      el.focus();
      el.dataset.arrived = "";
      // It fades out (instantly with reduced motion: see ThreadItem).
      const timer = window.setTimeout(() => delete el.dataset.arrived, 2500);
      return () => {
        window.clearTimeout(timer);
        delete el.dataset.arrived;
      };
    }
    const hash = window.location.hash;
    if (!/^#t\d+$/.test(hash)) return;
    document.getElementById(hash.slice(1))?.focus();
  }, [note]);
  return null;
}
