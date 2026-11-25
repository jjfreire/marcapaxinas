import "server-only";

import { getCurrentMember, type Member } from "@/lib/auth";

// For Server Actions: re-checks the session on every call, never trusting
// that the UI only showed the form to admins.
export async function requireAdmin(): Promise<Member | null> {
  const member = await getCurrentMember();
  return member?.isAdmin ? member : null;
}
