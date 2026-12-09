import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { and, eq, gt, isNotNull, isNull, lt, or } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";

import { db } from "@/db";
import { loginLinks, members, sessions } from "@/db/schema";
import { LOCALE_COOKIE, type Locale } from "@/i18n/config";

const SESSION_COOKIE = "mp_session";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export type Member = typeof members.$inferSelect;

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export function isValidInviteCode(code: string): boolean {
  const expected = process.env.INVITE_CODE;
  if (!expected) return false;
  // Hash both sides so the comparison is constant-time whatever the length.
  return timingSafeEqual(
    createHash("sha256").update(code).digest(),
    createHash("sha256").update(expected).digest(),
  );
}

const cookieOptions = {
  httpOnly: true,
  // Plain http is fine for `next dev`; deployments are behind https.
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: ONE_YEAR_SECONDS,
} as const;

// Server Actions only (cookies can't be set while rendering).
export async function startSession(memberId: string, locale: Locale) {
  const token = newToken();
  await db.insert(sessions).values({ tokenHash: hashToken(token), memberId });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, cookieOptions);
  jar.set(LOCALE_COOKIE, locale, { ...cookieOptions, httpOnly: false });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  jar.delete(SESSION_COOKIE);
}

// One-time links to log in on another device (Me, or `pnpm login-link`,
// which writes the same row): valid for LINK_MINUTES, used by a POST
// from a button, and deleted as they're used.
const LINK_MINUTES = 15;

export async function issueLoginLink(memberId: string): Promise<string> {
  const token = newToken();
  await db.insert(loginLinks).values({
    tokenHash: hashToken(token),
    memberId,
    expiresAt: new Date(Date.now() + LINK_MINUTES * 60_000),
  });
  return token;
}

// `used_at` is only set on links used before they were deleted on use.
const liveLink = (token: string, now: Date) =>
  and(eq(loginLinks.tokenHash, hashToken(token)), isNull(loginLinks.usedAt), gt(loginLinks.expiresAt, now));

// Whose link it is, shown before using it. A removed member's links are
// deleted; the member check is the backstop.
export async function loginLinkOwner(token: string): Promise<string | null> {
  const [row] = await db
    .select({ name: members.name })
    .from(loginLinks)
    .innerJoin(members, eq(loginLinks.memberId, members.id))
    .where(and(liveLink(token, new Date()), isNull(members.removedAt)))
    .limit(1);
  return row?.name ?? null;
}

// Uses the link up: deleted as it's read, so it can't be used twice.
// Returns whose it was, if they're still in the club.
export async function redeemLoginLink(token: string): Promise<string | null> {
  const [link] = await db
    .delete(loginLinks)
    .where(liveLink(token, new Date()))
    .returning({ memberId: loginLinks.memberId });
  if (!link) return null;
  const stillMember = await db.$count(members, and(eq(members.id, link.memberId), isNull(members.removedAt)));
  return stillMember ? link.memberId : null;
}

// Expired (or old, used) links, from the daily job.
export async function purgeLoginLinks(now: Date) {
  await db.delete(loginLinks).where(or(lt(loginLinks.expiresAt, now), isNotNull(loginLinks.usedAt)));
}

// This device's session, as stored (its hash), or null.
export async function currentSessionHash(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

export async function rememberLocale(locale: Locale) {
  (await cookies()).set(LOCALE_COOKIE, locale, { ...cookieOptions, httpOnly: false });
}

// The member logged in on this device, or null. A removed member is
// refused even if an old session row survived. Reads a cookie, so in a
// page it must run inside a <Suspense> boundary. Deduplicated per request.
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ member: members })
    .from(sessions)
    .innerJoin(members, eq(sessions.memberId, members.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(members.removedAt)))
    .limit(1);
  return row?.member ?? null;
});
