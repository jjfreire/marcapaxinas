import { Suspense } from "react";

import { PageSkeleton, Section, Title } from "@/components/blocks";
import { Confirm, ConfirmButton } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { listMembers } from "@/lib/data";
import { listFormerMembers } from "@/lib/members";
import { memberPage } from "@/lib/page";

import { changeRole, forgetFormerMember, removeFromClub } from "../actions";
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
// (club/actions.ts, lib/members.ts). Below, whoever was removed or left,
// each with "Delete for good" (decided 2026-12-09).
function ManageMembers() {
  return memberPage(
    async ({ member, dict, locale }) => {
      const c = dict.clubPage;
      const [people, former] = await Promise.all([listMembers(locale), listFormerMembers(locale)]);
      const admins = people.filter((m) => m.isAdmin).length;
      const listed = [...people.filter((p) => p.id === member.id), ...people.filter((p) => p.id !== member.id)];
      return (
        <>
          <Title back={{ href: `/${locale}/club`, label: c.backToClub }}>{c.manageMembers}</Title>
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
          {former.length > 0 && (
            <Section id="former-members" title={c.formerMembers}>
              <p className="mt-2 text-muted-foreground">{c.formerMembersHelp}</p>
              <ul>
                {former.map((m) => (
                  <li key={m.id} className="flex flex-col gap-3 border-b border-rule py-3">
                    <p className="flex min-h-10 items-center gap-3">
                      <MemberSeal member={m} />
                      <span className="min-w-0 font-semibold break-words">{m.name}</span>
                    </p>
                    <ForgetControl target={m} dict={c} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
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
        // Only another admin can give it back, but nothing is lost: neutral.
        <Confirm
          tone="neutral"
          trigger={dict.removeAdmin}
          triggerLabel={fmt(dict.removeAdminFor, name)}
          warning={dict.removeOwnAdminWarning}
          cancel={dict.cancel}
          className="open:w-full"
        >
          <form action={changeRole}>
            {roleFields}
            <ConfirmButton tone="neutral">{dict.removeOwnAdminConfirm}</ConfirmButton>
          </form>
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
          tone="danger"
          trigger={dict.remove}
          triggerLabel={fmt(dict.removeFor, name)}
          warning={fmt(dict.removeWarning, name)}
          cancel={dict.cancel}
          className="open:w-full"
        >
          <form action={removeFromClub}>
            <input type="hidden" name="memberId" value={target.id} />
            <ConfirmButton tone="danger" label={fmt(dict.removeConfirmFor, name)}>
              {dict.removeConfirm}
            </ConfirmButton>
          </form>
        </Confirm>
      )}
    </div>
  );
}

// Red: the name can't be brought back.
function ForgetControl({ target, dict }: { target: { id: string; name: string }; dict: Dictionary["clubPage"] }) {
  const name = { name: target.name };
  return (
    <Confirm
      tone="danger"
      trigger={dict.forget}
      triggerLabel={fmt(dict.forgetFor, name)}
      warning={fmt(dict.forgetWarning, name)}
      cancel={dict.cancel}
      className="open:w-full"
    >
      <form action={forgetFormerMember}>
        <input type="hidden" name="memberId" value={target.id} />
        <ConfirmButton tone="danger" label={fmt(dict.forgetConfirmFor, name)}>
          {dict.forgetConfirm}
        </ConfirmButton>
      </form>
    </Confirm>
  );
}
