"use client";

import { useEffect } from "react";

import { markSeen } from "@/app/[lang]/books/[id]/seen-actions";

// Records that this book's tab was opened, once it is on screen (not
// while rendering: a prefetch must not count as a visit), as of `at`,
// when the page was rendered: anything written since hasn't been shown.
// Renders nothing.
export function SeenMarker({
  bookId,
  tab,
  at,
}: {
  bookId: string;
  tab: "notes" | "characters" | "quotes";
  at: number;
}) {
  useEffect(() => {
    void markSeen(bookId, tab, at);
  }, [bookId, tab, at]);
  return null;
}
