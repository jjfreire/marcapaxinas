"use client";

import { useEffect, useRef } from "react";

// Moves the focus where the reader was sent, so keyboard and screen reader
// users carry on from there instead of from the top of the page. Render it
// with a `key` that changes with `n` and `note`.
// - After "show more" (`?n=40#t21`): the first new note.
// - With `note` (`?note=<id>`: the note you just posted, or the thread a
//   reply notification is about): that thread, with a short highlight.
//   After posting (`&posted=1`) it also says so, politely ("Nota
//   publicada"); arriving from a notification it doesn't.
export function FocusHash({ note, posted }: { note?: string; posted: string }) {
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (note) {
      // Once: the params are dropped from the URL right after (below), so
      // when Next shows this page again (it keeps pages you left mounted
      // but hidden, and reruns their effects), coming back doesn't jump
      // or flash.
      const url = new URL(window.location.href);
      if (url.searchParams.get("note") !== note) return;
      // Take the copy that shows, not a hidden page's. (checkVisibility is
      // Safari 17.4+.)
      const el = [...document.querySelectorAll<HTMLElement>(`[data-note="${CSS.escape(note)}"]`)].find(
        (e) => e.checkVisibility?.() ?? e.offsetParent !== null,
      );
      if (!el) return;
      const justPosted = url.searchParams.get("posted") === "1";
      // Same path and other params; Next folds native replaceState into
      // its router, so links and back keep working.
      url.searchParams.delete("note");
      url.searchParams.delete("posted");
      window.history.replaceState(null, "", url);
      el.focus();
      el.dataset.arrived = "";
      // Written straight into the region (it changes nothing React draws),
      // a moment after it appeared so screen readers notice the change.
      const region = status.current;
      if (justPosted && region) window.setTimeout(() => (region.textContent = posted), 150);
      // The highlight fades out (instantly with reduced motion: see
      // ThreadItem), and the focus ring goes with it if nothing moved it.
      const timer = window.setTimeout(() => {
        delete el.dataset.arrived;
        if (document.activeElement === el) el.blur();
      }, 2500);
      return () => {
        window.clearTimeout(timer);
        delete el.dataset.arrived;
      };
    }
    const hash = window.location.hash;
    if (!/^#t\d+$/.test(hash)) return;
    document.getElementById(hash.slice(1))?.focus();
  }, [note, posted]);

  // Always rendered, so the message is announced when it fills in.
  return (
    <p ref={status} role="status" className="sr-only" />
  );
}
