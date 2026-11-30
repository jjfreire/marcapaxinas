import { cn } from "cn";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { PageSkeleton, Title } from "@/components/blocks";
import { Button, buttonVariants } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { listMembers } from "@/lib/data";
import { memberPage } from "@/lib/page";

import { changeRole, removeFromClub } from "../actions";
import { CancelButton } from "../cancel-button";
import { MemberSeal, RoleMarks } from "../parts";

export default function MembersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ManageMembers />
    </Suspense>
  );
}

// Admins only: change someone's role, or remove them after confirming
// here (no browser dialog). Your own row only offers giving up the admin
// role, confirmed too since only another admin can give it back, and only
// while another admin remains; leaving is in "Me". Every control names the
// member for screen readers. The server re-checks all of it
// (club/actions.ts, lib/members.ts).
function ManageMembers() {
  return memberPage(
    async ({ member, dict, locale }) => {
      const c = dict.clubPage;
      const collator = new Intl.Collator(locale, { sensitivity: "base" });
      const people = (await listMembers()).sort((a, b) => collator.compare(a.name, b.name));
      const admins = people.filter((m) => m.isAdmin).length;
      const listed = [...people.filter((p) => p.id === member.id), ...people.filter((p) => p.id !== member.id)];
      return (
        <>
          <Link href={`/${locale}/club`} className={cn(buttonVariants({ variant: "link" }), "self-start px-0")}>
            <span aria-hidden>←</span> {c.backToClub}
          </Link>
          <Title>{c.manageMembers}</Title>
          <ul>
            {listed.map((m) => (
              <li key={m.id} className="flex flex-col gap-3 border-b border-rule py-3">
                <p className="flex min-h-10 items-center gap-3">
                  <MemberSeal member={m} />
                  <span className="min-w-0 font-semibold break-words">{m.name}</span>
                  <RoleMarks member={m} me={member.id} dict={c} />
                </p>
                {(m.id !== member.id || admins > 1) && (
                  <AdminControls target={m} self={m.id === member.id} dict={c} />
                )}
              </li>
            ))}
          </ul>
        </>
      );
    },
    { adminOnly: true },
  );
}

function AdminControls({ target, self, dict }: { target: Member; self: boolean; dict: Dictionary["clubPage"] }) {
  const name = { name: target.name };
  const roleFields = (
    <>
      <input type="hidden" name="memberId" value={target.id} />
      <input type="hidden" name="admin" value={target.isAdmin ? "0" : "1"} />
    </>
  );
  return (
    // Side by side; an open confirmation takes the whole row.
    <div className="flex flex-row flex-wrap items-start gap-3">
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
    <details className="open:w-full">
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
