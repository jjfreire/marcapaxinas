"use client";

import { useEffect, useRef } from "react";

// Moves the focus to `targetId` when `mine` turns true while the page is
// open (your reflection was just posted and its composer unmounted), never
// on the first render.
export function FocusWhenMine({ mine, targetId }: { mine: boolean; targetId: string }) {
  const before = useRef(mine);
  useEffect(() => {
    if (mine && !before.current) document.getElementById(targetId)?.focus();
    before.current = mine;
  }, [mine, targetId]);
  return null;
}
