"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { requireAdmin } from "@/lib/admin";
import { rotateInviteCode } from "@/lib/invite";
import { forgetMember, removeMember, setAdmin } from "@/lib/members";

import { recheckReveals } from "@/lib/rating-reveal";
import { idSchema } from "@/lib/forms";

// Admin controls on the Club screen. Each one re-checks the session and
// the admin role; lib/members.ts re-checks the invariants (one admin
// remains, nobody removes themselves here). A refused change just
// refreshes the page, which then shows how things really are.

const roleSchema = z.object({ memberId: idSchema, admin: z.enum(["1", "0"]) });
const removeSchema = z.object({ memberId: idSchema });

export async function changeRole(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = roleSchema.safeParse(Object.fromEntries(formData));
  if (admin && parsed.success) await setAdmin(admin.id, parsed.data.memberId, parsed.data.admin === "1");
  refresh();
}

export async function removeFromClub(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = removeSchema.safeParse(Object.fromEntries(formData));
  if (admin && parsed.success && (await removeMember(admin.id, parsed.data.memberId))) {
    // Their scores may have been the only ones missing.
    await recheckReveals({ memberId: parsed.data.memberId });
  }
  refresh();
}

// "Delete for good" on a former member (decided 2026-12-09).
export async function forgetFormerMember(formData: FormData) {
  const admin = await requireAdmin();
  const parsed = removeSchema.safeParse(Object.fromEntries(formData));
  if (admin && parsed.success) await forgetMember(admin.id, parsed.data.memberId);
  // Their name was on pages all over the club, in every language.
  revalidatePath("/[lang]", "layout");
  refresh();
}

// "Change the link" (decided 2026-12-09): a new invite code; the old link
// stops working, and nobody already in the club is affected.
export async function changeInviteLink() {
  if (await requireAdmin()) await rotateInviteCode(db);
  refresh();
}
