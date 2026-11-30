import type { ReactNode } from "react";

import { Kicker } from "@/components/blocks";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";

// Pieces shared by the Club screen and its member management.

// A section heading as on the Books screen: a kicker and a rule that fills
// the row.
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <h2 id={id} className="flex items-center gap-3">
        <Kicker>{title}</Kicker>
        <span className="h-px flex-1 bg-rule" aria-hidden />
      </h2>
      {children}
    </section>
  );
}

// A member's seal: their avatar, or the initial of their name without one.
export function MemberSeal({ member }: { member: Pick<Member, "name" | "avatar"> }) {
  return (
    <span
      className="grid size-10 shrink-0 place-items-center rounded-full border-[1.5px] border-foreground bg-card text-lg font-bold uppercase"
      aria-hidden
    >
      {member.avatar ?? Array.from(member.name.trim())[0] ?? "?"}
    </span>
  );
}

// "Tú" and "Admin" after a name, in ink: labels to read, not footnotes.
export function RoleMarks({ member, me, dict }: { member: Member; me: string; dict: Dictionary["clubPage"] }) {
  return (
    <span className="flex shrink-0 flex-wrap gap-2">
      {member.id === me && <Mark>{dict.you}</Mark>}
      {member.isAdmin && <Mark>{dict.admin}</Mark>}
    </span>
  );
}

function Mark({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-sm border border-foreground px-1.5 text-xs leading-5 font-bold tracking-widest uppercase">
      {children}
    </span>
  );
}
