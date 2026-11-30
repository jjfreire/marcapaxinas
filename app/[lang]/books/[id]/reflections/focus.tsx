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

// Brings `targetId` into view when the page opens on its hash (home's
// "Leave your final reflection"): the block streams in after the
// navigation's own scroll to the hash, which then finds nothing, and the
// rating block above can push it below a phone's first screen.
export function ScrollToHash({ targetId }: { targetId: string }) {
  useEffect(() => {
    if (window.location.hash !== `#${targetId}`) return;
    document.getElementById(targetId)?.scrollIntoView({ block: "start" });
  }, [targetId]);
  return null;
}
