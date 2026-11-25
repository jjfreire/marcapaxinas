"use client";

import { useEffect } from "react";

// After "show more" (`?n=40#t21`), move focus to the first new note, so
// keyboard and screen reader users carry on from there instead of from the
// top of the page. Render it with a `key` that changes with `n`.
export function FocusHash() {
  useEffect(() => {
    const hash = window.location.hash;
    if (!/^#t\d+$/.test(hash)) return;
    document.getElementById(hash.slice(1))?.focus();
  }, []);
  return null;
}
