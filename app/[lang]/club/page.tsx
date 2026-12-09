import { cn } from "cn";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { PageSkeleton, Section, Title } from "@/components/blocks";
import { Confirm, ConfirmButton } from "@/components/confirm";
import { Timeline } from "@/components/timeline";
import { Button, buttonVariants } from "@/components/ui/button";
import { VoteCard } from "@/components/vote-card";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { canAddBooks } from "@/lib/books";
import { renderNow } from "@/lib/data";
import { formatMonth, formatMonthInText, plural } from "@/lib/format";
import { currentInviteCode } from "@/lib/invite";
import { requestOrigin } from "@/lib/origin";
import { memberPage } from "@/lib/page";
import { getClubBoard } from "@/lib/shelf";
import { listLiveVotes, listPastVotes, MIN_VOTE_MEMBERS } from "@/lib/votes";
import { instantToWall } from "@/lib/zoned";

import { changeInviteLink } from "./actions";
import { InviteLink } from "./invite-link";
import { MemberSeal, RoleMarks } from "./parts";

export default function ClubPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Club />
    </Suspense>
  );
}

// The club at a glance (PLAN.md, decided 2026-11-30): who and since when,
// the running vote, where everyone is on this month's books (positions
// only, never anything they wrote), the members, past votes, and for
// admins the invite link and the way to run the club.
function Club() {
  return memberPage(async ({ member, club, dict, locale }) => {
    const now = await renderNow();
    const month = instantToWall(now, club.timeZone).slice(0, 7);
    const [board, live, past] = await Promise.all([getClubBoard(month, locale), listLiveVotes(now), listPastVotes(now)]);
    const c = dict.clubPage;
    const { people } = board;
    // You first, then everyone else by name.
    const listed = [...people.filter((p) => p.id === member.id), ...people.filter((p) => p.id !== member.id)];
    const readingSomething = new Set(board.books.flatMap((b) => b.readers.map((r) => r.id)));
    const notReading = people.filter((p) => !readingSomething.has(p.id)).map((p) => p.name);
    const names = new Intl.ListFormat(locale, { type: "conjunction" }).format(notReading);
    const invite = member.isAdmin ? await inviteUrl(locale) : null;

    return (
      <>
        <div className="flex flex-col gap-2">
          <Title>{c.title}</Title>
          {board.since && (
            <p className="text-muted-foreground">
              {fmt(plural(c.members, people.length), {
                month: formatMonthInText(locale, instantToWall(board.since, club.timeZone).slice(0, 7)),
              })}
            </p>
          )}
        </div>

        {live.map(({ vote, phase }) => (
          <VoteCard key={vote.id} vote={vote} phase={phase} zone={club.timeZone} dict={dict} locale={locale} />
        ))}

        <Section id="club-month" title={fmt(c.thisMonthHeading, { month: formatMonthInText(locale, month) })}>
          {board.books.length === 0 ? (
            <div className="flex flex-col items-start pt-3">
              <p className="text-muted-foreground">{c.noBooks}</p>
              {canAddBooks(member, club) && (
                <Link href={`/${locale}/books?tab=club`} className={cn(buttonVariants({ variant: "link" }), "px-0")}>
                  {c.addBook}
                </Link>
              )}
            </div>
          ) : (
            <>
              {board.books.map((book) => (
                <article key={book.id} aria-labelledby={`month-${book.id}`} className="flex flex-col gap-2 border-b border-rule py-4">
                  <h3 id={`month-${book.id}`} className="font-serif text-lg leading-snug font-bold">
                    <Link
                      href={`/${locale}/books/${book.id}`}
                      className="inline-flex min-h-11 items-center underline decoration-rule underline-offset-4"
                    >
                      {book.title}
                    </Link>
                  </h3>
                  <p className="-mt-2 italic">{book.author}</p>
                  {book.readers.length > 0 ? (
                    <Timeline
                      unit={book.anchorUnit}
                      length={book.length}
                      readers={book.readers}
                      me={member.id}
                      dict={dict}
                      showDetails
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">{dict.shelf.readersNone}</p>
                  )}
                </article>
              ))}
              {notReading.length > 0 && (
                <p className="pt-3 text-muted-foreground">{fmt(plural(c.notReadingAny, notReading.length), { names })}</p>
              )}
            </>
          )}
        </Section>

        <Section id="club-members" title={c.membersTitle}>
          {/* A long list would push past votes and the admin rows far down:
              past 10 members, the first 8 show and the rest wait behind
              "Ver los N miembros". */}
          {listed.length > 10 ? (
            <>
              <MemberList members={listed.slice(0, 8)} me={member.id} dict={c} />
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 border-b border-rule py-2 font-semibold [&::-webkit-details-marker]:hidden">
                  {fmt(c.showAllMembers, { count: listed.length })}
                  <span aria-hidden className="shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none">
                    →
                  </span>
                </summary>
                <MemberList members={listed.slice(8)} me={member.id} dict={c} />
              </details>
            </>
          ) : (
            <MemberList members={listed} me={member.id} dict={c} />
          )}
        </Section>

        {past.length > 0 && (
          <Section id="club-past-votes" title={c.pastVotes}>
            <ul>
              {past.map((v) => (
                <li key={v.id}>
                  <RowLink href={`/${locale}/votes/${v.id}`}>
                    <span className="flex min-w-0 flex-wrap gap-x-3">
                      <span className="font-semibold">{formatMonth(locale, v.month)}</span>
                      {v.winner ? (
                        <span className="italic">{v.winner}</span>
                      ) : (
                        <span className="text-muted-foreground">{c.noWinner}</span>
                      )}
                    </span>
                  </RowLink>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {member.isAdmin && !invite && (
          // No code yet: INVITE_CODE unset or shorter than 16 characters
          // (lib/invite.ts). Nothing to lose, so one step.
          <Section id="club-invite" title={c.invite}>
            <div className="flex flex-col items-start gap-3 pt-3">
              <p className="text-muted-foreground">{c.noInviteLink}</p>
              <form action={changeInviteLink}>
                <Button type="submit" variant="outline">
                  {c.createLink}
                </Button>
              </form>
            </div>
          </Section>
        )}
        {invite && (
          <Section id="club-invite" title={c.invite}>
            <div className="flex flex-col gap-3 pt-3">
              {/* Keyed on the link: a new one starts with "Copiar" again
                  and its confirmation closed. */}
              <InviteLink
                key={invite}
                url={invite}
                clubName={club.name}
                copy={{ inviteLink: c.inviteLink, copy: c.copy, copied: c.copied, share: c.share }}
              >
                {/* After Copy and Share: neutral, it removes nobody. */}
                <Confirm tone="neutral" trigger={c.changeLink} warning={c.changeLinkWarning} cancel={c.cancel} className="open:w-full">
                  <form action={changeInviteLink}>
                    <ConfirmButton tone="neutral">{c.changeLinkConfirm}</ConfirmButton>
                  </form>
                </Confirm>
              </InviteLink>
              <p className="text-sm text-muted-foreground">{c.inviteHelp}</p>
            </div>
          </Section>
        )}

        {member.isAdmin && (
          <Section id="club-admin" title={c.administer}>
            <ul>
              {/* A running vote already has its block (and link) above, and
                  a second one can't be opened. */}
              {live.length === 0 && (
                <li>
                  {people.length >= MIN_VOTE_MEMBERS ? (
                    <RowLink href={`/${locale}/votes/new`}>{dict.votes.open}</RowLink>
                  ) : (
                    <p className="flex min-h-11 items-center border-b border-rule py-2 text-muted-foreground">
                      {dict.votes.tooFewMembers}
                    </p>
                  )}
                </li>
              )}
              <li>
                <RowLink href={`/${locale}/club/members`}>{c.manageMembers}</RowLink>
              </li>
              <li>
                <RowLink href={`/${locale}/club/settings`}>{c.settings}</RowLink>
              </li>
            </ul>
          </Section>
        )}
      </>
    );
  });
}

function MemberList({ members, me, dict }: { members: Member[]; me: string; dict: Dictionary["clubPage"] }) {
  return (
    <ul>
      {members.map((m) => (
        <li key={m.id} className="flex min-h-14 items-center gap-3 border-b border-rule py-2">
          <MemberSeal member={m} />
          <span className="min-w-0 font-semibold break-words">{m.name}</span>
          <RoleMarks member={m} me={me} dict={dict} />
        </li>
      ))}
    </ul>
  );
}

// A ruled 44px row that leads somewhere, with an arrow at the end.
function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="flex min-h-11 items-center justify-between gap-3 border-b border-rule py-2 hover:bg-muted/40"
    >
      {children}
      <span aria-hidden className="shrink-0">
        →
      </span>
    </Link>
  );
}

// The link anyone can join with (admins only: never rendered for anyone
// else), on the origin this request came in on; without one, just the
// path.
async function inviteUrl(locale: Locale) {
  const code = await currentInviteCode();
  if (!code) return null;
  return `${(await requestOrigin()) ?? ""}/${locale}/join/${encodeURIComponent(code)}`;
}

