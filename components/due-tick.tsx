"use client";

import { useEffect } from "react";

import { tick } from "@/app/[lang]/notifications/actions";

// Asks the server, once a member page shows, to send any notification
// that's due by now (lib/notify-due.ts). Renders nothing.
export function DueTick() {
  useEffect(() => {
    void tick();
  }, []);
  return null;
}
