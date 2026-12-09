import "server-only";

import { and, eq, isNotNull, isNull, ne, or, sql } from "drizzle-orm";

import { db, type Tx } from "@/db";
import { loginLinks, members, notificationPrefs, notifications, pushSubscriptions, sessions } from "@/db/schema";
import { byName } from "@/lib/format";
import { rotateInviteCode } from "@/lib/invite";
import { FORGOTTEN_NAME } from "@/lib/names";

// Member management (decided 2026-11-26). Removing a member is soft: the
// row stays with `removedAt` set, so everything they wrote keeps their
// name and avatar, while they lose access and drop out of every list.
//
// Each function runs in one transaction. libSQL opens it as a write
// transaction (BEGIN IMMEDIATE), so two admins acting at once can't both
// pass the "one admin remains" check.


const active = isNull(members.removedAt);

const activeAdmins = (tx: Tx) => tx.$count(members, and(active, eq(members.isAdmin, true)));

// Thrown inside a transaction to roll it back when an invariant breaks.
class Refused extends Error {}

const refusedToFalse = (err: unknown) => {
  if (err instanceof Refused) return false;
  throw err;
};

// The actor must still be in the club and an admin when the transaction
// runs: requireAdmin() ran before it, and another admin may have demoted
// or removed them in between.
async function actorIsAdmin(tx: Tx, actorId: string) {
  return (await tx.$count(members, and(eq(members.id, actorId), active, eq(members.isAdmin, true)))) > 0;
}

// Makes `targetId` an admin or a plain member. Turning an admin back into
// a member needs another admin left. Returns whether anything changed.
export async function setAdmin(actorId: string, targetId: string, isAdmin: boolean): Promise<boolean> {
  return db
    .transaction(async (tx) => {
      if (!(await actorIsAdmin(tx, actorId))) return false;
      const [target] = await tx
        .select({ isAdmin: members.isAdmin })
        .from(members)
        .where(and(eq(members.id, targetId), active));
      if (!target || target.isAdmin === isAdmin) return false;
      await tx.update(members).set({ isAdmin }).where(eq(members.id, targetId));
      if ((await activeAdmins(tx)) === 0) throw new Refused();
      return true;
    })
    .catch(refusedToFalse);
}

// An admin removes someone else from the club. Admins leave from "Me"
// instead (leaveClub), which handles handing over the admin role. Two
// admins removing each other at once: the second transaction finds its
// actor already removed and does nothing.
export async function removeMember(actorId: string, targetId: string): Promise<boolean> {
  if (actorId === targetId) return false;
  return db
    .transaction(async (tx) => {
      if (!(await actorIsAdmin(tx, actorId))) return false;
      const [target] = await tx.select({ id: members.id }).from(members).where(and(eq(members.id, targetId), active));
      if (!target) return false;
      await softRemove(tx, targetId);
      // So they can't come back with the link they had.
      await rotateInviteCode(tx);
      if ((await activeAdmins(tx)) === 0) throw new Refused();
      return true;
    })
    .catch(refusedToFalse);
}

// Former members (decided 2026-12-09): removed or gone, still named on
// what they wrote, until an admin deletes them for good.
export async function listFormerMembers(locale: string) {
  const rows = await db
    .select({ id: members.id, name: members.name, avatar: members.avatar })
    .from(members)
    .where(and(isNotNull(members.removedAt), ne(members.name, FORGOTTEN_NAME)));
  return rows.sort(byName(locale));
}

// "Delete for good": the name and avatar go, so their texts read "Former
// member"; the texts, and others' words about them, stay. Replies they
// sent leave the name in other people's bells too (`by`, or the name on
// notifications older than `by`, which may also catch an active member's
// of the same name: cosmetic, and gone within 30 days). What was only theirs goes: their own
// notifications and settings. Only for someone already out of the club.
export async function forgetMember(actorId: string, targetId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await actorIsAdmin(tx, actorId))) return false;
    const [target] = await tx
      .select({ name: members.name })
      .from(members)
      .where(and(eq(members.id, targetId), isNotNull(members.removedAt), ne(members.name, FORGOTTEN_NAME)));
    if (!target) return false;
    await tx
      .update(members)
      .set({ name: FORGOTTEN_NAME, avatar: null, locale: null })
      .where(eq(members.id, targetId));
    await tx
      .update(notifications)
      .set({ params: sql`json_set(${notifications.params}, '$.name', ${FORGOTTEN_NAME})` })
      .where(
        and(
          eq(notifications.kind, "reply"),
          or(
            sql`json_extract(${notifications.params}, '$.by') = ${targetId}`,
            and(
              sql`json_extract(${notifications.params}, '$.by') is null`,
              sql`json_extract(${notifications.params}, '$.name') = ${target.name}`,
            ),
          ),
        ),
      );
    await tx.delete(notifications).where(eq(notifications.memberId, targetId));
    await tx.delete(notificationPrefs).where(eq(notificationPrefs.memberId, targetId));
    // Removed before this deleted them on removal.
    await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.memberId, targetId));
    return true;
  });
}

// The member leaves the club. The only member left can't. If they were the
// last admin, a random remaining member becomes admin.
export async function leaveClub(memberId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const others = await tx.$count(members, and(active, ne(members.id, memberId)));
    if (others === 0) return false;
    await softRemove(tx, memberId);
    if ((await activeAdmins(tx)) === 0) {
      const [heir] = await tx
        .select({ id: members.id })
        .from(members)
        .where(active)
        .orderBy(sql`random()`)
        .limit(1);
      if (heir) await tx.update(members).set({ isAdmin: true }).where(eq(members.id, heir.id));
    }
    return true;
  });
}

// Mark removed and cut every way back in: sessions on all their devices
// and any unused login link. They keep nothing else, not even the admin
// role, so admin counts only ever see members still in the club.
async function softRemove(tx: Tx, memberId: string) {
  await tx.update(members).set({ removedAt: new Date(), isAdmin: false }).where(eq(members.id, memberId));
  // Their devices go too (the sessions' cascade would take them, but not
  // where foreign keys are off).
  await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.memberId, memberId));
  await tx.delete(sessions).where(eq(sessions.memberId, memberId));
  await tx.delete(loginLinks).where(eq(loginLinks.memberId, memberId));
}

// What "Me" needs to show the leave section: whether the member is the
// only one left (then they can't leave) and the only admin (then someone
// else becomes admin).
export async function leaveContext(memberId: string) {
  const [others, admins] = await Promise.all([
    db.$count(members, and(active, ne(members.id, memberId))),
    db.$count(members, and(active, eq(members.isAdmin, true))),
  ]);
  return { alone: others === 0, lastAdmin: admins <= 1 };
}
