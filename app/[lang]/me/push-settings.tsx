"use client";

import { useActionState, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { type Locale, messageFor } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { FormState } from "@/lib/forms";
import { notifyCategories, type Prefs } from "@/lib/notify-text";

import {
  deletePushSubscription,
  pushPublicKey,
  savePrefs,
  type SavePrefsError,
  savePushSubscription,
  sendTestPush,
} from "./push-actions";

type State = "checking" | "on" | "off" | "denied" | "install" | "unsupported" | "error";
// The keys of `notify` each part uses (the page picks them).
export type DeviceCopy = Pick<Dictionary["notify"], DeviceKey>;
type DeviceKey =
  | "disable"
  | "enable"
  | "sendTest"
  | "settingsHelp"
  | "stateDenied"
  | "stateError"
  | "stateInstall"
  | "stateOff"
  | "stateOn"
  | "stateUnsupported"
  | "testFailed"
  | "testSent";
export type TypesCopy = Pick<Dictionary["notify"], "types" | "typesHelp" | "typesSave">;

// This device's push notifications (M5): what state it's in and what to
// do about it, on/off, and a test that sends a real notification here
// (the only way to know the whole chain works).
export function PushDevice({ copy, locale }: { copy: DeviceCopy; locale: Locale }) {
  const [state, setState] = useState<State>("checking");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<"sent" | "failed" | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = await currentState();
      if (cancelled) return;
      setState(next.state);
      setEndpoint(next.endpoint);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setBusy(true);
    setTest(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const key = await pushPublicKey();
      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key ? urlBase64ToBytes(key) : undefined,
      });
      const json = subscription.toJSON();
      const saved = await savePushSubscription({
        endpoint: subscription.endpoint,
        p256dh: json.keys?.p256dh,
        auth: json.keys?.auth,
      });
      setEndpoint(saved ? subscription.endpoint : null);
      setState(saved ? "on" : "error");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setTest(null);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/sw.js");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await deletePushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setEndpoint(null);
      setState("off");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    if (!endpoint) return;
    setBusy(true);
    try {
      setTest((await sendTestPush({ endpoint, lang: locale })) ? "sent" : "failed");
    } catch {
      setTest("failed");
    } finally {
      setBusy(false);
    }
  }

  const message = {
    checking: "",
    on: copy.stateOn,
    off: copy.stateOff,
    denied: copy.stateDenied,
    install: copy.stateInstall,
    unsupported: copy.stateUnsupported,
    error: copy.stateError,
  }[state];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{copy.settingsHelp}</p>
      {/* Two regions always there (a role that changes isn't announced
          everywhere): what's normal, and what went wrong. */}
      <p role="status" className={state === "on" ? "font-medium empty:hidden" : "empty:hidden"}>
        {state === "error" ? "" : message}
      </p>
      <p role="alert" className="empty:hidden">
        {state === "error" ? message : ""}
      </p>
      {(state === "off" || state === "error") && (
        <Button type="button" onClick={enable} disabled={busy} className="self-start">
          {copy.enable}
        </Button>
      )}
      {state === "on" && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={sendTest} disabled={busy}>
            {copy.sendTest}
          </Button>
          <Button type="button" variant="ghost" onClick={disable} disabled={busy} className="text-muted-foreground">
            {copy.disable}
          </Button>
        </div>
      )}
      {/* Always there, so screen readers announce what fills it. */}
      <p role="status" className="text-sm empty:hidden">
        {test === "sent" ? copy.testSent : ""}
      </p>
      <p role="alert" className="text-sm empty:hidden">
        {test === "failed" ? copy.testFailed : ""}
      </p>
    </div>
  );
}

async function currentState(): Promise<{ state: State; endpoint: string | null }> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  // iPhone: Web Push exists only in the installed app.
  if (ios && !standalone) return { state: "install", endpoint: null };
  if (!supported) return { state: "unsupported", endpoint: null };
  if (Notification.permission === "denied") return { state: "denied", endpoint: null };
  const registration = await navigator.serviceWorker.getRegistration("/sw.js");
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription && Notification.permission === "granted") {
    // Make sure the server has it (it may have been forgotten).
    const json = subscription.toJSON();
    await savePushSubscription({ endpoint: subscription.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth });
    return { state: "on", endpoint: subscription.endpoint };
  }
  return { state: "off", endpoint: null };
}

function urlBase64ToBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// Which kinds of notification I get, in the bell and on every device.
export function NotificationTypes({
  copy,
  saved,
  failed,
  initial,
}: {
  copy: TypesCopy;
  saved: string;
  failed: string;
  initial: Prefs;
}) {
  const [state, action, pending] = useActionState<FormState<SavePrefsError>, FormData>(savePrefs, {});
  return (
    <form action={action} className="flex flex-col gap-1">
      <p className="mb-2 text-sm text-muted-foreground">{copy.typesHelp}</p>
      {notifyCategories.map((key) => (
        <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            name={key}
            defaultChecked={initial[key]}
            className="size-5 accent-stamp focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
          <span>{copy.types[key]}</span>
        </label>
      ))}
      <div className="mt-2 flex items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>
          {copy.typesSave}
        </Button>
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
          {state.ok ? saved : ""}
        </p>
        <p role="alert" className="text-sm text-destructive empty:hidden">
          {/* Whatever went wrong, the same words: try again. */}
          {messageFor(state.error, { failed, forbidden: failed, invalidForm: failed }) ?? ""}
        </p>
      </div>
    </form>
  );
}
