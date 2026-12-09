import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { eq } from "drizzle-orm";

import { type Db, db } from "@/db";
import { club } from "@/db/schema";

// The invite link's code (M7, decided 2026-12-09). INVITE_CODE seeds it;
// it changes when an admin removes someone (so they can't come back with
// the old link) or asks for a new link, and from then on it lives in the
// club row and INVITE_CODE no longer works. Codes are at least
// MIN_INVITE_LENGTH characters: a shorter INVITE_CODE isn't an invite.
export const MIN_INVITE_LENGTH = 16;

export function seedInviteCode(): string | null {
  const code = process.env.INVITE_CODE?.trim();
  return code && code.length >= MIN_INVITE_LENGTH ? code : null;
}

export async function currentInviteCode(conn: Db = db): Promise<string | null> {
  const [row] = await conn.select({ code: club.inviteCode }).from(club).limit(1);
  return row?.code ?? seedInviteCode();
}

export async function isValidInviteCode(code: string): Promise<boolean> {
  const expected = await currentInviteCode();
  if (!expected) return false;
  // Hash both sides so the comparison is constant-time whatever the length.
  return timingSafeEqual(
    createHash("sha256").update(code).digest(),
    createHash("sha256").update(expected).digest(),
  );
}

// 24 URL-safe characters (144 random bits).
export const newInviteCode = () => randomBytes(18).toString("base64url");

// In the transaction that removes a member, or on its own.
export async function rotateInviteCode(tx: Db): Promise<void> {
  await tx.update(club).set({ inviteCode: newInviteCode() }).where(eq(club.id, 1));
}
