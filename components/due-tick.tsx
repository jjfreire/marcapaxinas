"use client";

import { useEffect } from "react";

import { tick } from "@/app/[lang]/notifications/actions";

// Once a member page shows: asks the server to send any notification
// that's due by now (lib/notify-due.ts), and checks for a newer service
// worker. Renders nothing.
export function DueTick() {
  useEffect(() => {
    void tick();
    // A device with notifications on picks up a new service worker
    // (public/sw.js) without turning them off and on again.
    navigator.serviceWorker
      ?.getRegistration("/sw.js")
      .then((registration) => registration?.update())
      .catch(() => {});
  }, []);
  return null;
}
