import { cn } from "cn";
import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton, Title } from "@/components/blocks";
import { Button, buttonVariants } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { currentMonth } from "@/lib/data";
import { formatMonth, formatPosition } from "@/lib/format";
import { memberPage } from "@/lib/page";
import { getClubBoard } from "@/lib/shelf";

import { changeRole, removeFromClub } from "./actions";

export default function ClubPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Members />
    </Suspense>
  );
}

// Everyone in the club and where they are on this month's books. No notes
// or anything else they wrote: that stays on each book's page.
function Members() {
  return memberPage(async ({ member, dict, locale }) => {
    const month = await currentMonth();
    const board = await getClubBoard(month);
    const admins = board.filter(({ member: m }) => m.isAdmin).length;
    return (
      <>
        <Title aside={`${dict.clubPage.thisMonth}: ${formatMonth(locale, month)}`}>{dict.clubPage.title}</Title>
        <ul>
          {board.map(({ member: m, reading }) => (
            <li key={m.id} className="flex gap-3 border-b border-rule py-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-foreground text-xl" aria-hidden>
                {m.avatar ?? "🙂"}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className={m.id === member.id ? "font-bold" : "font-semibold"}>{m.name}</span>
                  {m.isAdmin && (
                    <span className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                      {dict.clubPage.admin}
                    </span>
                  )}
                </p>
                {reading.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{dict.clubPage.notReading}</p>
                ) : (
                  <ul className="flex flex-col gap-0.5">
                    {reading.map(({ book, position }) => (
                      <li key={book.id} className="flex flex-wrap gap-x-2 text-sm">
                        <Link href={`/${locale}/books/${book.id}`} className="italic underline decoration-rule underline-offset-4">
                          {book.title}
                        </Link>
                        <span className="">
                          {position === 0
                            ? dict.home.notStarted
                            : position >= book.length
                              ? dict.home.finished
                              : formatPosition(dict, book.anchorUnit, position)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {member.isAdmin && (m.id !== member.id || admins > 1) && (
                  <AdminControls target={m} self={m.id === member.id} dict={dict.clubPage} />
                )}
              </div>
            </li>
          ))}
        </ul>
        {member.isAdmin && (
          <Link href={`/${locale}/club/settings`} className={buttonVariants({ variant: "outline", className: "self-start" })}>
            {dict.clubPage.settings}
          </Link>
        )}
      </>
    );
  });
}

// For admins: change someone's role, or remove them after confirming here
// (no browser dialog). Your own row only offers giving up the admin role,
// and only while another admin remains; leaving is in "Me". The server
// re-checks all of it (lib/members.ts).
function AdminControls({ target, self, dict }: { target: Member; self: boolean; dict: Dictionary["clubPage"] }) {
  return (
    <div role="group" aria-label={fmt(dict.manage, { name: target.name })} className="mt-2 flex flex-col items-start gap-2">
      <form action={changeRole}>
        <input type="hidden" name="memberId" value={target.id} />
        <input type="hidden" name="admin" value={target.isAdmin ? "0" : "1"} />
        <Button type="submit" variant="outline">
          {target.isAdmin ? dict.removeAdmin : dict.makeAdmin}
        </Button>
      </form>
      {!self && (
        <details className="w-full">
          <summary className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
            {dict.remove}
          </summary>
          <form
            action={removeFromClub}
            className="mt-3 flex flex-col items-start gap-3 rounded-md border-2 border-dashed border-stamp p-3"
          >
            <p>{fmt(dict.removeWarning, { name: target.name })}</p>
            <input type="hidden" name="memberId" value={target.id} />
            <Button type="submit">{fmt(dict.removeConfirm, { name: target.name })}</Button>
          </form>
        </details>
      )}
    </div>
  );
}
