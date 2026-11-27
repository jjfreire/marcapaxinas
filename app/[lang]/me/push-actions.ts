"use server";

import { and, asc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { club, notificationPrefs, pushSubscriptions } from "@/db/schema";
import { locales } from "@/i18n/config";
import { dictionaryFor } from "@/i18n/all";
import { currentSessionHash, getCurrentMember } from "@/lib/auth";
import { type FormState, formValues } from "@/lib/forms";
import { deliver, isPushEndpoint, vapidKeys } from "@/lib/push";

const MAX_DEVICES = 10;

const subscriptionSchema = z.object({
  endpoint: z.url().max(2000).refine(isPushEndpoint),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
});

// The public key a device subscribes with.
export async function pushPublicKey(): Promise<string | null> {
  if (!(await getCurrentMember())) return null;
  return (await vapidKeys())?.publicKey ?? null;
}

// This device turned notifications on, in this session. The app's https
// origin is the push keys' contact (no config), refreshed on every
// subscription so a wrong one corrects itself.
export async function savePushSubscription(input: unknown): Promise<boolean> {
  const member = await getCurrentMember();
  const sessionHash = await currentSessionHash();
  if (!member || !sessionHash) return false;
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return false;
  const { endpoint, p256dh, auth } = parsed.data;
  // Only this browser knows its endpoint, so whoever sends it holds the
  // device: if it was someone else's (a shared phone whose previous
  // session lingers), it becomes this member's.
  const [existing] = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
  if (!existing || existing.memberId !== member.id) {
    // At most MAX_DEVICES per member: the oldest goes.
    const mine = await db
      .select({ endpoint: pushSubscriptions.endpoint })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.memberId, member.id))
      .orderBy(asc(pushSubscriptions.createdAt));
    for (const old of mine.slice(0, Math.max(0, mine.length - MAX_DEVICES + 1))) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, old.endpoint));
    }
  }
  await db
    .insert(pushSubscriptions)
    .values({ endpoint, p256dh, auth, memberId: member.id, sessionHash })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh, auth, sessionHash, memberId: member.id } });
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host) && (h.get("x-forwarded-proto") ?? "http") === "https") {
    await db.update(club).set({ pushSubject: `https://${host}` });
  }
  return true;
}

export async function deletePushSubscription(endpoint: unknown): Promise<void> {
  const member = await getCurrentMember();
  const parsed = z.url().max(2000).safeParse(endpoint);
  if (!member || !parsed.success) return;
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.endpoint, parsed.data), eq(pushSubscriptions.memberId, member.id)));
}

// "Send me a test notification", to this device only.
export async function sendTestPush(input: unknown): Promise<boolean> {
  const member = await getCurrentMember();
  const parsed = z.object({ endpoint: z.url().max(2000), lang: z.enum(locales) }).safeParse(input);
  if (!member || !parsed.success) return false;
  const { endpoint, lang } = parsed.data;
  const [sub] = await db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.memberId, member.id)));
  const keys = await vapidKeys();
  const [clubRow] = await db.select({ name: club.name }).from(club).limit(1);
  if (!sub || !keys) return false;
  const payload = JSON.stringify({
    title: clubRow?.name ?? "marcapaxinas",
    body: dictionaryFor(lang).notify.test,
    tag: "test",
    url: `/${lang}/me`,
  });
  return deliver(sub, payload, keys, null);
}

const prefsSchema = z.object({
  news: z.literal("on").optional(),
  replies: z.literal("on").optional(),
  votes: z.literal("on").optional(),
  books: z.literal("on").optional(),
  meetups: z.literal("on").optional(),
  reminders: z.literal("on").optional(),
});

// Which kinds a member wants, for the bell and every device.
export async function savePrefs(_prev: FormState, formData: FormData): Promise<FormState> {
  const member = await getCurrentMember();
  if (!member) return { error: "forbidden" };
  const parsed = prefsSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const on = (key: keyof typeof parsed.data) => parsed.data[key] === "on";
  const values = {
    news: on("news"),
    replies: on("replies"),
    votes: on("votes"),
    books: on("books"),
    meetups: on("meetups"),
    reminders: on("reminders"),
  };
  try {
    await db
      .insert(notificationPrefs)
      .values({ memberId: member.id, ...values })
      .onConflictDoUpdate({ target: notificationPrefs.memberId, set: values });
  } catch {
    return { error: "failed" };
  }
  refresh();
  return { ok: true, nonce: Date.now() };
}
