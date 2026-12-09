import "server-only";

import { createHash } from "node:crypto";

import { eq, inArray, isNull } from "drizzle-orm";
import * as webpush from "web-push";

import { db } from "@/db";
import { club, members, pushSubscriptions } from "@/db/schema";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { dictionaryFor } from "@/i18n/all";
import { getClub } from "@/lib/data";
import { type Kind, notificationText, type Params } from "@/lib/notify-text";

// Web Push (M5). The VAPID keys are generated the first time they're
// needed and kept in the club row: no config. Messages go to each
// device's push service (Google, Apple, Mozilla), encrypted for it.

export async function vapidKeys() {
  const [row] = await db.select().from(club).limit(1);
  if (!row) return null;
  if (row.vapidPublicKey && row.vapidPrivateKey) {
    return { publicKey: row.vapidPublicKey, privateKey: row.vapidPrivateKey, subject: subjectOf(row.pushSubject) };
  }
  const keys = webpush.generateVAPIDKeys();
  // Only the first writer wins if two requests generate at once.
  await db
    .update(club)
    .set({ vapidPublicKey: keys.publicKey, vapidPrivateKey: keys.privateKey })
    .where(isNull(club.vapidPublicKey));
  return vapidKeys();
}

// The keys' contact: the app's https origin, or a placeholder on plain
// http (local use), which push services accept.
function subjectOf(origin: string | null) {
  return origin?.startsWith("https://") ? origin : "mailto:push@marcapaxinas.invalid";
}

// Only the browsers' push services: an endpoint is a URL the server will
// call, so anything else (an internal address) is refused. The e2e
// suite's fake service is allowed by PUSH_TEST_HOSTS, set only there.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export function isPushEndpoint(endpoint: string) {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const testHosts = (process.env.PUSH_TEST_HOSTS ?? "").split(",").filter(Boolean);
  return PUSH_HOSTS.some((h) => h.test(url.hostname)) || testHosts.includes(url.hostname);
}

export type Outgoing = {
  memberId: string;
  kind: Kind;
  params: Params;
  href: string;
  count: number;
  collapseKey: string | null;
};

// Sends each notification to all of its member's devices, in their
// language. A device whose subscription is gone (404/410) is forgotten.
export async function sendPush(items: Outgoing[]) {
  if (items.length === 0) return;
  const ids = [...new Set(items.map((i) => i.memberId))];
  const [subs, people, keys, clubRow] = await Promise.all([
    db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.memberId, ids)),
    db.select({ id: members.id, locale: members.locale }).from(members).where(inArray(members.id, ids)),
    vapidKeys(),
    getClub(),
  ]);
  if (!keys || subs.length === 0) return;
  await Promise.all(
    items.flatMap((item) => {
      const saved = people.find((p) => p.id === item.memberId)?.locale;
      const locale: Locale = saved && isLocale(saved) ? saved : defaultLocale;
      const text = notificationText(dictionaryFor(locale), locale, item.kind, item.params, item.count);
      const payload = JSON.stringify({
        title: clubRow?.name ?? "marcapaxinas",
        body: text,
        // Same tag: the phone replaces the previous one (book news).
        tag: item.collapseKey ?? `${item.kind}:${item.href}`,
        url: `/${locale}${item.href}`,
      });
      return subs
        .filter((s) => s.memberId === item.memberId)
        .map((s) => deliver(s, payload, keys, item.collapseKey));
    }),
  );
}

export async function deliver(
  sub: { endpoint: string; p256dh: string; auth: string },
  payload: string,
  keys: { publicKey: string; privateKey: string; subject: string },
  collapseKey: string | null,
): Promise<boolean> {
  if (!isPushEndpoint(sub.endpoint)) return false;
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
      vapidDetails: keys,
      TTL: 24 * 3600,
      // A newer message with the same topic replaces one not yet delivered.
      topic: collapseKey ? topicOf(collapseKey) : undefined,
    });
    return true;
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, sub.endpoint));
    } else {
      // Not the endpoint: it's the device's secret address.
      console.error("push delivery failed", status ?? error);
    }
    return false;
  }
}

// Topics are at most 32 URL-safe base64 characters.
function topicOf(key: string) {
  return createHash("sha256").update(key).digest("base64url").slice(0, 32);
}
