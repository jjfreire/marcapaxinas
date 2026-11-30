import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Bell } from "@/components/bell";
import { BottomNav } from "@/components/bottom-nav";
import { DueTick } from "@/components/due-tick";
import { UnlockNoticeHost } from "@/components/unlock-notice";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { listInbox } from "@/lib/inbox";

// Header + page body + bottom navigation for a logged-in member.
export function Shell({
  member,
  dict,
  locale,
  clubName,
  timeZone,
  children,
}: {
  member: Member;
  dict: Dictionary;
  locale: Locale;
  clubName: string;
  timeZone: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="flex items-center justify-between gap-3 px-4 pt-[calc(env(safe-area-inset-top,0px)+1rem)] pb-2">
        <Link href={`/${locale}`} className="flex min-h-11 min-w-0 flex-col justify-center">
          <span className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            {dict.nav.kicker}
          </span>
          <span className="truncate font-serif text-xl font-bold leading-tight">{clubName}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          <BellSlot member={member} dict={dict} locale={locale} timeZone={timeZone} />
          <Link
            href={`/${locale}/me`}
            aria-label={dict.nav.me}
            className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-foreground text-xl"
          >
            {member.avatar ?? "🙂"}
          </Link>
        </div>
      </header>
      {/* While the unlock notice shows, room for it too: nothing the member
          just used ends up under it. */}
      <main className="flex flex-1 flex-col gap-5 px-4 pt-2 pb-28 has-[[data-unlock]]:pb-48">
        {children}
        {/* Last in <main>: the next tab stops after the page's content. */}
        <UnlockNoticeHost memberId={member.id} />
      </main>
      <DueTick />
      <BottomNav
        locale={locale}
        labels={{ home: dict.nav.home, books: dict.nav.books, club: dict.nav.club, me: dict.nav.meShort, main: dict.nav.main }}
      />
    </div>
  );
}

async function BellSlot({
  member,
  dict,
  locale,
  timeZone,
}: {
  member: Member;
  dict: Dictionary;
  locale: Locale;
  timeZone: string;
}) {
  await connection();
  const now = new Date();
  const items = await listInbox(member.id, dict, locale, now);
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone });
  return (
    <Bell
      items={items.map(({ at, ...item }) => ({ ...item, date: day.format(at) }))}
      unread={items.some((i) => i.unread)}
      // The newest one shown: what arrives after it stays unread.
      renderedAt={items[0]?.at ?? now.getTime()}
      labels={{
        bell: dict.notify.bell,
        bellUnread: dict.notify.bellUnread,
        title: dict.notify.panelTitle,
        empty: dict.notify.empty,
        close: dict.notify.close,
        unread: dict.notify.unread,
      }}
    />
  );
}

// For pages someone without a session can reach.
export function Bare({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-4 py-10">
      <p className="text-sm font-bold tracking-widest text-muted-foreground uppercase">marcapaxinas</p>
      {children}
    </main>
  );
}
