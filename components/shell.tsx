import Link from "next/link";
import type { ReactNode } from "react";

import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";

// Header + page body for a logged-in member.
export function Shell({
  member,
  dict,
  locale,
  clubName,
  children,
}: {
  member: Member;
  dict: Dictionary;
  locale: Locale;
  clubName: string;
  children: ReactNode;
}) {
  const link = "rounded-md px-2 py-1 text-sm text-muted hover:text-ink";
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5 px-4 pb-16 pt-4">
      <header className="flex items-center justify-between gap-3">
        <Link href={`/${locale}`} className="truncate font-serif text-lg font-semibold">
          {clubName}
        </Link>
        <nav className="flex shrink-0 items-center gap-1">
          <Link href={`/${locale}`} className={link}>
            {dict.nav.home}
          </Link>
          {member.isAdmin && (
            <Link href={`/${locale}/club`} className={link}>
              {dict.nav.club}
            </Link>
          )}
          <Link href={`/${locale}/me`} className={link} aria-label={dict.nav.me}>
            {member.avatar ?? "🙂"}
          </Link>
        </nav>
      </header>
      <main className="flex flex-col gap-5">{children}</main>
    </div>
  );
}

// For pages someone without a session can reach.
export function Bare({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-4 py-10">
      <p className="font-serif text-lg text-muted">marcapaxinas</p>
      {children}
    </main>
  );
}
