"use client";

import { useEffect } from "react";

import { markSeen } from "@/app/[lang]/books/[id]/seen";

// Records that this book's tab was opened, once it is on screen (not
// while rendering: a prefetch must not count as a visit). Renders nothing.
export function SeenMarker({ bookId, tab }: { bookId: string; tab: "notes" | "characters" | "quotes" }) {
  useEffect(() => {
    void markSeen(bookId, tab);
  }, [bookId, tab]);
  return null;
}
