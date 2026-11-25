"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/admin";
import { removeMember, setAdmin } from "@/lib/members";

// Admin controls on the Club screen. Each one re-checks the session and
// the admin role; lib/members.ts re-checks the invariants (one admin
// remains, nobody removes themselves here). A refused change just
// refreshes the page, which then shows how things really are.

const roleSchema = z.object({ memberId: z.uuid(), admin: z.enum(["1", "0"]) });
const removeSchema = z.object({ memberId: z.uuid() });

export async function changeRole(formData: FormData) {
  if (!(await requireAdmin())) return;
  const parsed = roleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  await setAdmin(parsed.data.memberId, parsed.data.admin === "1");
  refresh();
}

export async function removeFromClub(formData: FormData) {
  const admin = await requireAdmin();
  if (!admin) return;
  const parsed = removeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  await removeMember(admin.id, parsed.data.memberId);
  refresh();
}
