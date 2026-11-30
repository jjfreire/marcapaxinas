"use client";

import { useEffect } from "react";

import { SHELF_COOKIE } from "@/lib/shelf-ids";

// Remembers the shelf you're looking at, so Books opens on it next time and
// the bottom nav's "Libros" and a book's "←" take you back to it
// (2026-11-30). Set from the client after the page shows: a Server Component can't set
// cookies while it renders. Not sensitive, so not httpOnly.
export function RememberShelf({ view }: { view: "club" | "mine" }) {
  useEffect(() => {
    document.cookie = `${SHELF_COOKIE}=${view}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, [view]);
  return null;
}
