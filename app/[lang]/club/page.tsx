import { cn } from "cn";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { PageSkeleton, Title } from "@/components/blocks";
import { Button, buttonVariants } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { countMembers, currentMonth } from "@/lib/data";
import { formatMonth, formatPosition } from "@/lib/format";
import { memberPage } from "@/lib/page";
import { getClubBoard } from "@/lib/shelf";

import { changeRole, removeFromClub } from "./actions";
import { CancelButton } from "./cancel-button";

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
    const [board, memberCount] = await Promise.all([getClubBoard(month), countMembers()]);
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
        {member.isAdmin &&
          (memberCount >= 3 ? (
            <Link href={`/${locale}/votes/new`} className={buttonVariants({ variant: "outline", className: "self-start" })}>
              {dict.votes.open}
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">{dict.votes.tooFewMembers}</p>
          ))}
        {member.isAdmin && (
          <Link href={`/${locale}/club/settings`} className={buttonVariants({ variant: "outline", className: "self-start" })}>
            {dict.clubPage.settings}
          </Link>
        )}
      </>
    );
  });
}

// For admins, behind one "Manage" disclosure per member so the screen
// stays a list: change someone's role, or remove them after confirming
// here (no browser dialog). Your own row only offers giving up the admin
// role, confirmed too since only another admin can give it back, and only
// while another admin remains; leaving is in "Me". Every control names the
// member for screen readers. The server re-checks all of it
// (lib/members.ts).
function AdminControls({ target, self, dict }: { target: Member; self: boolean; dict: Dictionary["clubPage"] }) {
  const name = { name: target.name };
  const roleFields = (
    <>
      <input type="hidden" name="memberId" value={target.id} />
      <input type="hidden" name="admin" value={target.isAdmin ? "0" : "1"} />
    </>
  );
  return (
    <details className="mt-1 w-full">
      <summary aria-label={fmt(dict.manageFor, name)} className={cn(buttonVariants({ variant: "outline" }), summaryClass)}>
        {dict.manage}
      </summary>
      <div className="mt-3 flex flex-col items-start gap-5">
        {self ? (
          <Confirm
            open={dict.removeAdmin}
            openLabel={fmt(dict.removeAdminFor, name)}
            warning={dict.removeOwnAdminWarning}
            confirm={dict.removeOwnAdminConfirm}
            cancel={dict.cancel}
            action={changeRole}
          >
            {roleFields}
          </Confirm>
        ) : (
          <form action={changeRole}>
            {roleFields}
            <Button
              type="submit"
              variant="outline"
              aria-label={fmt(target.isAdmin ? dict.removeAdminFor : dict.makeAdminFor, name)}
            >
              {target.isAdmin ? dict.removeAdmin : dict.makeAdmin}
            </Button>
          </form>
        )}
        {!self && (
          <Confirm
            open={dict.remove}
            openLabel={fmt(dict.removeFor, name)}
            warning={fmt(dict.removeWarning, name)}
            confirm={dict.removeConfirm}
            confirmLabel={fmt(dict.removeConfirmFor, name)}
            cancel={dict.cancel}
            action={removeFromClub}
          >
            <input type="hidden" name="memberId" value={target.id} />
          </Confirm>
        )}
      </div>
    </details>
  );
}

const summaryClass = "cursor-pointer list-none [&::-webkit-details-marker]:hidden";

// A two-step action: the summary opens a box that says what happens, with
// the real button (filling the box, so a long label wraps) and "Cancel".
function Confirm({
  open,
  openLabel,
  warning,
  confirm,
  confirmLabel,
  cancel,
  action,
  children,
}: {
  open: string;
  openLabel: string;
  warning: string;
  confirm: string;
  confirmLabel?: string;
  cancel: string;
  action: (formData: FormData) => Promise<void>;
  children: ReactNode;
}) {
  return (
    <details className="w-full">
      <summary aria-label={openLabel} className={cn(buttonVariants({ variant: "outline" }), summaryClass)}>
        {open}
      </summary>
      <form action={action} className="mt-3 flex flex-col gap-3 rounded-md border-2 border-dashed border-stamp p-3">
        <p className="break-words">{warning}</p>
        {children}
        <Button type="submit" aria-label={confirmLabel} className="h-auto min-h-11 w-full py-2 whitespace-normal">
          {confirm}
        </Button>
        <CancelButton label={cancel} />
      </form>
    </details>
  );
}
