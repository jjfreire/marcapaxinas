import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton, Title } from "@/components/blocks";
import { buttonVariants } from "@/components/ui/button";
import { currentMonth } from "@/lib/data";
import { formatMonth, formatPosition } from "@/lib/format";
import { memberPage } from "@/lib/page";
import { getClubBoard } from "@/lib/shelf";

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
    return (
      <>
        <Title aside={`${dict.clubPage.thisMonth}: ${formatMonth(locale, month)}`}>{dict.clubPage.title}</Title>
        <ul>
          {board.map(({ member: m, reading }) => (
            <li key={m.id} className="flex gap-3 border-b border-rule py-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-foreground text-xl" aria-hidden>
                {m.avatar ?? "🙂"}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className={m.id === member.id ? "font-bold" : "font-semibold"}>{m.name}</span>
                  {m.isAdmin && (
                    <span className="font-mono text-xs font-bold tracking-widest text-muted-foreground uppercase">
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
                        <span className="font-mono">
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
