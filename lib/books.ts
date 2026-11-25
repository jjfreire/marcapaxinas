import "server-only";

import type { Member } from "@/lib/auth";
import type { Book, Club } from "@/lib/data";

// Who may do what with books (decided 2026-11-25). Server Actions call
// these after re-reading the session; pages call them to decide what to
// show.

export function canAddBooks(member: Member, club: Club) {
  return member.isAdmin || club.booksAddedBy === "everyone";
}

// Edit or delete a book: whoever added it, and admins.
export function canManageBook(member: Member, book: Pick<Book, "createdBy">) {
  return member.isAdmin || (book.createdBy !== null && book.createdBy === member.id);
}
