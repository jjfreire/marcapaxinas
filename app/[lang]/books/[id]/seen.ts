"use server";

import { z } from "zod";

import { getCurrentMember } from "@/lib/auth";
import { newsTabs, recordVisit } from "@/lib/news";

const schema = z.object({ bookId: z.uuid(), tab: z.enum(newsTabs) });

// "New" marks: the member opened this tab of the book now. No refresh: the
// page keeps showing what was new when it rendered.
export async function markSeen(bookId: string, tab: string) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse({ bookId, tab });
  if (!parsed.success) return;
  await recordVisit(member.id, parsed.data.bookId, parsed.data.tab, new Date());
}
