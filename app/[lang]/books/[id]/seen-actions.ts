"use server";

import { z } from "zod";

import { getCurrentMember } from "@/lib/auth";
import { getBook } from "@/lib/discussion";
import { bookTabs } from "@/db/schema";
import { recordVisit } from "@/lib/news";
import { idSchema } from "@/lib/forms";

const schema = z.object({ bookId: idSchema, tab: z.enum(bookTabs), at: z.number().int().positive() });

// "New" marks: the member opened this tab of the book now. No refresh: the
// page keeps showing what was new when it rendered.
export async function markSeen(bookId: string, tab: string, at: number) {
  const member = await getCurrentMember();
  if (!member) return;
  const parsed = schema.safeParse({ bookId, tab, at });
  if (!parsed.success || !(await getBook(parsed.data.bookId))) return;
  // When the page was rendered, never in the future.
  const seenAt = new Date(Math.min(parsed.data.at, Date.now()));
  await recordVisit(member.id, parsed.data.bookId, parsed.data.tab, seenAt);
}
