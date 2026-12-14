import { cn } from "cn";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { FormField, PageSkeleton, Panel, StampText, Title } from "@/components/blocks";
import { ComposeForm } from "@/components/compose-form";
import { Confirm, ConfirmButton } from "@/components/confirm";
import { RefreshForm } from "@/components/refresh-form";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { limits } from "@/db/schema";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Member } from "@/lib/auth";
import { type Club, renderNow } from "@/lib/data";
import { formatDeadline, formatDeadlineDay, formatMonthInText, meetingFormat, plural } from "@/lib/format";
import { wallDaysAhead } from "@/lib/zoned";
import { shownName } from "@/lib/names";
import { memberPage } from "@/lib/page";
import { withinEditWindow } from "@/lib/discussion";
import { type Candidate, getVoteRow, getVoteView, mayWithdraw, type Vote } from "@/lib/votes";

import { RUNOFF_FORM, RunoffForm } from "./runoff-form";
import { StampRow, STAMPS_FORM, StampsSubmit } from "./stamp-row";
import { cancelVote, castStamps, closePhase, confirmWinner, fixSuggestion, suggestBook, withdrawSuggestion } from "../actions";
import { fieldLimits } from "@/lib/limits";
import { idSchema } from "@/lib/forms";

export default function VotePage({ params }: PageProps<"/[lang]/votes/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VoteScreen params={params} />
    </Suspense>
  );
}

type View = Awaited<ReturnType<typeof getVoteView>>;
type Ctx = { vote: Vote; view: View; member: Member; club: Club; dict: Dictionary; locale: Locale; now: Date };

// One vote: the call (suggest your book), the voting (your 3-2-1 stamps)
// or the results. What's hidden before it closes (anonymous authors,
// everyone else's stamps) is never read for the page: see lib/votes.ts.
async function VoteScreen({ params }: Pick<PageProps<"/[lang]/votes/[id]">, "params">) {
  const { id } = await params;
  return memberPage(async ({ member, club, dict, locale }) => {
    const vote = idSchema.safeParse(id).success ? await getVoteRow(id) : null;
    if (!vote) notFound();
    const now = await renderNow();
    const view = await getVoteView(vote, member.id, now);
    const ctx: Ctx = { vote, view, member, club, dict, locale, now };
    const v = dict.votes;
    const turnout = view.turnout && plural(v.turnout, view.turnout.voted, { of: view.turnout.of });
    const status = {
      call: fmt(v.call, { date: formatDeadline(locale, vote.suggestUntil, club.timeZone) }),
      voting: fmt(v.voting, { date: formatDeadline(locale, vote.voteUntil, club.timeZone) }),
      closed: v.closed,
      done: v.done,
      cancelled: v.cancelled,
    }[view.phase];

    return (
      <>
        <Title back={{ href: `/${locale}/club`, label: dict.clubPage.backToClub }} barAside={turnout}>
          {fmt(vote.runoffOf ? v.runoffTitle : v.title, { month: formatMonthInText(locale, vote.month) })}
        </Title>
        <div>
          <p className="font-medium">{status}</p>
          {turnout && <p className="text-muted-foreground">{turnout}</p>}
          {vote.runoffOf && (
            <Link href={`/${locale}/votes/${vote.runoffOf}`} className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4"
            >
              {v.firstRound}
            </Link>
          )}
        </div>
        {view.phase === "call" && <Call {...ctx} />}
        {view.phase === "voting" && <Voting {...ctx} />}
        {(view.phase === "closed" || view.phase === "done") && <Results {...ctx} />}
        {/* A first round handed to a second one has nothing left to manage. */}
        {member.isAdmin && !view.runoff && (view.phase === "call" || view.phase === "voting" || view.phase === "closed") && (
          <Manage {...ctx} />
        )}
      </>
    );
  });
}

// The call says what comes next, for everyone: a member who has just put
// forward a book otherwise looks for the vote and finds none yet.
function Call(ctx: Ctx) {
  const { view, vote, club, dict, locale } = ctx;
  const mine = view.candidates.some((c) => c.mine);
  return (
    <>
      <p>
        {fmt(dict.votes.callHow, { voteDay: formatDeadlineDay(locale, vote.voteUntil, club.timeZone) })}
      </p>
      <Candidates {...ctx} />
      {!mine && <SuggestForm {...ctx} />}
    </>
  );
}

// Voting: the stamps sit on each book's card (2026-12-13, the
// maintainer: three selects repeated every title below the list), and
// the form at the end only sends them (StampRow).

function Voting(ctx: Ctx) {
  const { view, vote, dict } = ctx;
  const v = dict.votes;
  return (
    <>
      <p>{plural(v.stampsHelp, view.values.length)}</p>
      <p id="stamps-keys" className="sr-only">
        {v.stampsKeys}
      </p>
      <Candidates {...ctx} />
      <ComposeForm
        id={STAMPS_FORM}
        action={castStamps}
        hidden={{ voteId: vote.id }}
        messages={{
          invalidForm: dict.common.invalidForm,
          forbidden: dict.common.forbidden,
          stampNone: v.stampNone,
          stampOwn: v.stampOwn,
          stampDifferent: v.stampDifferent,
          votingClosed: v.votingClosed,
          notSaved: v.notSaved,
        }}
      >
        <StampsSubmit
          key={[...view.myStamps].join()}
          values={view.values}
          saved={Object.fromEntries(view.myStamps)}
          labels={{ cast: v.cast, save: v.recast }}
          savedNote={v.castSaved}
          messages={Object.fromEntries(view.values.map((_, i) => [i + 1, plural(v.stampsLeft, i + 1)]))}
        />
      </ComposeForm>
      <p className="text-sm text-muted-foreground">{v.hiddenUntilClose}</p>
    </>
  );
}

function Results(ctx: Ctx) {
  const { view, vote, member, dict, locale } = ctx;
  const v = dict.votes;
  const top = view.winners;
  const winner = top.length === 1 ? view.candidates.find((c) => c.id === top[0]) : undefined;
  const note =
    view.candidates.length === 0
      ? v.noWinner
      : view.candidates.length === 1
        ? v.single
        : view.runoff
          ? v.runoffHappening
          : top.length > 1
            ? vote.runoffOf
              ? v.tieAgain
              : v.tie
            : view.tiebreak && winner
              ? fmt(view.tiebreak === "stamps" ? v.tieByStamps : v.tieByTopStamps, {
                  points: plural(v.points, winner.points ?? 0),
                  title: winner.title,
                  top: plural(v.points, view.values[0]),
                })
              : null;
  return (
    <section aria-labelledby="results-title" className="flex flex-col gap-3">
      <h2 id="results-title" className="border-b border-foreground pb-1.5 font-serif text-lg font-bold">
        {v.resultsTitle}
      </h2>
      {view.voters !== null && view.candidates.length > 1 && (
        <p className="text-sm text-muted-foreground">{plural(v.voters, view.voters)}</p>
      )}
      {note && <p>{note}</p>}
      {view.candidates.length > 0 && (
        <ol className="border-b border-rule">
          {view.candidates.map((c) => (
            <li key={c.id} className="flex flex-col gap-1.5 border-b border-rule py-3 last:border-b-0">
              <CandidateHead c={c} dict={dict}>
                {view.candidates.length > 1 && (
                  <span className="shrink-0 font-bold tabular-nums">{plural(v.points, c.points ?? 0)}</span>
                )}
              </CandidateHead>
              {top.length === 1 && top[0] === c.id && view.candidates.length > 1 && (
                <span className="self-start">
                  <StampText>{v.winner}</StampText>
                </span>
              )}
              {c.stampedBy.length > 0 && (
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  {c.stampedBy.map((s) => (
                    <li key={s.memberId} className="inline-flex items-center gap-1">
                      {s.avatar && <span aria-hidden>{s.avatar}</span>}
                      <span>
                        {shownName(s.name, dict.common.formerMember)} ({plural(v.points, s.points)})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {view.phase === "closed" && member.isAdmin && !view.runoff && top.includes(c.id) && (
                <ComposeForm
                  action={confirmWinner}
                  hidden={{ voteId: vote.id, suggestionId: c.id, lang: locale }}
                  submitLabel={v.confirm}
                  submitFor={fmt(v.confirmFor, { title: c.title, month: formatMonthInText(locale, vote.month) })}
                  messages={{
                    invalidForm: dict.common.invalidForm,
                    forbidden: dict.common.forbidden,
                    notWinner: v.notWinner,
                    missingLength: v.missingLength,
                  }}
                >
                  {null}
                </ComposeForm>
              )}
            </li>
          ))}
        </ol>
      )}
      {view.candidates.length > 1 && <p className="text-muted-foreground">{v.othersNotCarried}</p>}
      {view.runoff && (
        <Link href={`/${locale}/votes/${view.runoff}`} className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
          {v.goToRunoff}
        </Link>
      )}
      {/* Still tied after the tiebreaks: an admin picks one above, or
          opens a second round among them (2026-12-13). */}
      {view.phase === "closed" && member.isAdmin && !view.runoff && !vote.runoffOf && top.length > 1 && (
        <Confirm
          tone="neutral"
          trigger={v.runoffOpen}
          warning={
            <RunoffForm
              voteId={vote.id}
              locale={locale}
              initial={wallDaysAhead(ctx.now, ctx.club.timeZone, 3, 22)}
              format={meetingFormat(locale)}
              zone={ctx.club.timeZone}
              dict={{ votes: v, common: dict.common }}
            />
          }
          cancel={dict.common.cancel}
          className="w-full"
        >
          <ConfirmButton tone="neutral" form={RUNOFF_FORM}>
            {v.runoffConfirm}
          </ConfirmButton>
        </Confirm>
      )}
      {/* On a tie the note above already says who decides. */}
      {view.phase === "closed" && !member.isAdmin && !view.runoff && top.length === 1 && (
        <p className="text-muted-foreground">{v.waitingConfirm}</p>
      )}
      {view.phase === "done" && vote.bookId && (
        <Link href={`/${locale}/books/${vote.bookId}`} className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
          {dict.bookPage.goToDiscussion}
        </Link>
      )}
    </section>
  );
}

function CandidateHead({ c, dict, children }: { c: Candidate; dict: Dictionary; children?: ReactNode }) {
  const v = dict.votes;
  const by = c.mine ? (c.anonymous ? v.yoursAnonymous : v.yours) : c.by ? fmt(v.by, { name: shownName(c.by.name, dict.common.formerMember) }) : v.byAnonymous;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-serif text-lg leading-snug font-bold">{c.title}</h3>
        {children}
      </div>
      <p className="-mt-1 italic">{c.author}</p>
      {c.reason && (
        <p className="text-muted-foreground">
          <span className="font-bold text-foreground">{v.reasonLabel}</span> {c.reason}
        </p>
      )}
      <p className={cn("text-sm", c.mine ? "font-bold text-stamp" : "text-muted-foreground")}>
        {c.by?.avatar && !c.mine && <span aria-hidden>{c.by.avatar} </span>}
        {by}
        {c.edited && ` (${dict.discussion.edited})`}
      </p>
    </>
  );
}

function Candidates(ctx: Ctx) {
  const { vote, view, dict, member, club, now } = ctx;
  const v = dict.votes;
  return (
    <section aria-labelledby="candidates-title" className="flex flex-col gap-3">
      <h2 id="candidates-title" className="border-b border-foreground pb-1.5 font-serif text-lg font-bold">
        {v.candidatesTitle} ({view.candidates.length})
      </h2>
      {view.candidates.length === 0 ? (
        <p className="text-muted-foreground">{v.noCandidates}</p>
      ) : (
        <ul className="border-b border-rule">
          {view.candidates.map((c) => {
            // A second round's books are the first round's, as they were voted.
            const canFix = c.mine && !vote.runoffOf && withinEditWindow(c.createdAt, club.editWindowMinutes, now);
            const canWithdraw = view.phase === "call" && mayWithdraw(c.mine, member.isAdmin);
            return (
              <li key={c.id} className="flex flex-col gap-1.5 border-b border-rule py-3 last:border-b-0">
                <CandidateHead c={c} dict={dict} />
                {/* Not on your own suggestion (2026-12-13): only you see that. */}
                {view.phase === "voting" && !c.mine && (
                  <StampRow
                    candidateId={c.id}
                    values={view.values}
                    mine={[...view.myStamps].find(([, id]) => id === c.id)?.[0] ?? null}
                    rowLabel={v.stampsTitle}
                    hintId="stamps-keys"
                    names={Object.fromEntries(
                      view.values.map((points) => [points, fmt(v.stamp, { points: plural(v.points, points), title: c.title })]),
                    )}
                  />
                )}
                {(canFix || canWithdraw) && (
                  <div className="flex flex-wrap items-center gap-x-4">
                    {canFix && (
                      <details className="w-full">
                        <summary
                          className={cn(
                            buttonVariants({ variant: "link" }),
                            "cursor-pointer list-none px-0 text-sm [&::-webkit-details-marker]:hidden",
                          )}
                        >
                          {v.fix}
                        </summary>
                        <div className="mt-2 flex flex-col gap-3">
                          <p className="text-sm text-muted-foreground">
                            {fmt(v.fixHint, { minutes: club.editWindowMinutes })}
                          </p>
                          <ComposeForm
                            action={fixSuggestion}
                            hidden={{ suggestionId: c.id }}
                            submitLabel={dict.common.save}
                            messages={{
                              invalidForm: dict.common.invalidForm,
                              notAllowed: dict.discussion.notAllowed,
                              suggestionGone: v.suggestionGone,
                              editExpired: v.editExpired,
                              callClosed: v.callClosed,
                            }}
                          >
                            <FormField id={`fix-title-${c.id}`} label={dict.book.title}>
                              <Input id={`fix-title-${c.id}`} name="title" required maxLength={fieldLimits.title} defaultValue={c.title} />
                            </FormField>
                            <FormField id={`fix-author-${c.id}`} label={dict.book.author}>
                              <Input id={`fix-author-${c.id}`} name="author" required maxLength={fieldLimits.author} defaultValue={c.author} />
                            </FormField>
                          </ComposeForm>
                        </div>
                      </details>
                    )}
                    {canWithdraw && (
                      <Confirm
                        tone="danger"
                        trigger={c.mine ? v.withdraw : v.withdrawAny}
                        triggerLabel={fmt(c.mine ? v.withdrawMineFor : v.withdrawFor, { title: c.title })}
                        warning={c.mine ? v.withdrawMineWarning : v.withdrawWarning}
                        cancel={v.keep}
                        quiet
                        className="open:w-full"
                      >
                        <RefreshForm action={withdrawSuggestion}>
                          <input type="hidden" name="suggestionId" value={c.id} />
                          <ConfirmButton tone="danger" label={fmt(v.withdrawConfirmFor, { title: c.title })}>
                            {v.withdrawConfirm}
                          </ConfirmButton>
                        </RefreshForm>
                      </Confirm>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SuggestForm({ vote, club, dict }: Ctx) {
  const v = dict.votes;
  const optional = (label: string) => `${label} (${dict.book.optional})`;
  return (
    <Panel className="flex flex-col gap-4">
      <h2 className="font-serif text-lg font-bold">{v.suggestTitle}</h2>
      <p className="text-muted-foreground">{v.suggestHelp}</p>
      <ComposeForm
        action={suggestBook}
        hidden={{ voteId: vote.id }}
        submitLabel={v.submitSuggestion}
        messages={{
          invalidForm: dict.common.invalidForm,
          forbidden: dict.common.forbidden,
          alreadySuggested: v.alreadySuggested,
          callClosed: v.callClosed,
        }}
      >
        <FormField id="title" label={dict.book.title}>
          <Input id="title" name="title" required maxLength={fieldLimits.title} autoComplete="off" />
        </FormField>
        <FormField id="author" label={dict.book.author}>
          <Input id="author" name="author" required maxLength={fieldLimits.author} autoComplete="off" />
        </FormField>
        {club.anchorUnit !== "percent" && (
          <FormField id="length" label={dict.units[club.anchorUnit].length}>
            <Input
              id="length"
              name="length"
              type="number"
              inputMode="numeric"
              min={1}
              max={fieldLimits.bookLength}
              required
              autoComplete="transaction-amount"
            />
          </FormField>
        )}
        <FormField id="reason" label={optional(v.reason)}>
          <Textarea id="reason" name="reason" maxLength={limits.suggestionReason} rows={3} />
        </FormField>
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" name="anonymous" className="size-5 accent-stamp" aria-describedby="anonymous-warning" />
            <span>{v.anonymous}</span>
          </label>
          <p id="anonymous-warning" className="text-sm text-muted-foreground">
            {v.anonymousWarning}
          </p>
        </div>
      </ComposeForm>
    </Panel>
  );
}

// For admins, last on the page and in plain sight (two actions don't need
// a disclosure): end the current phase now, then, under its own heading
// and in red, cancel the vote. Both ask once more in a box that says what
// happens (no browser dialog).
function Manage({ vote, view, dict, locale }: Ctx) {
  const v = dict.votes;
  const closing = view.phase === "call" || view.phase === "voting";
  return (
    <section aria-labelledby="manage-title" className="mt-4 flex flex-col gap-4">
      <h2 id="manage-title" className="border-b border-foreground pb-1.5 font-serif text-lg font-bold">
        {v.manage}
      </h2>
      {closing && (
        // Keyed by phase: once the call closes, the box folds away instead of
        // offering "close the voting" under the same finger.
        <Confirm
          key={view.phase}
          tone="neutral"
          trigger={view.phase === "call" ? v.closeCall : v.closeVoting}
          warning={view.phase === "call" ? v.closeCallWarning : v.closeVotingWarning}
          cancel={v.keep}
          className="w-full"
        >
          <RefreshForm action={closePhase}>
            <input type="hidden" name="voteId" value={vote.id} />
            <input type="hidden" name="phase" value={view.phase} />
            <ConfirmButton tone="neutral">{view.phase === "call" ? v.closeCallConfirm : v.closeVotingConfirm}</ConfirmButton>
          </RefreshForm>
        </Confirm>
      )}
      <div className="flex flex-col gap-2">
        <h3 className="font-medium">{v.cancel}</h3>
        <p className="text-sm text-muted-foreground">{v.cancelWarning}</p>
        <Confirm tone="danger" trigger={v.cancel} cancel={dict.common.cancel} className="w-full">
          <form action={cancelVote}>
            <input type="hidden" name="voteId" value={vote.id} />
            <input type="hidden" name="lang" value={locale} />
            <ConfirmButton tone="danger">{v.cancelConfirm}</ConfirmButton>
          </form>
        </Confirm>
      </div>
    </section>
  );
}
