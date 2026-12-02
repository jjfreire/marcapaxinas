import { cn } from "cn";

import { CancelButton } from "@/app/[lang]/club/cancel-button";
import { ComposeForm } from "@/components/compose-form";
import { RefreshForm } from "@/components/refresh-form";
import { RatingBar } from "@/components/rating-bar";
import { Button, buttonVariants } from "@/components/ui/button";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { BookContext } from "@/lib/book-page";
import { formatDayMonth, formatScore, formatWeekday } from "@/lib/format";
import { ratingSummaries } from "@/lib/ratings";

import { ScrollToHash } from "../reflections/focus";
import { hideRatingsAgain, rateBook, revealRatings } from "./actions";
import type { RatingRow, RatingState } from "./state";

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// "Valoración", on top of a book's notes (M6, decided 2026-11-27), only
// for club readings. Blind until every club rater has rated, the deadline
// passes (the meetup, or the end of the next month: 2026-12-02) or an
// admin reveals it: until then everyone sees only how many have rated, and each
// rater their own score. Then the club's rating as ten boxes and who
// gave what, with the later readings apart (also by name).
export async function Rating({ ctx, state }: { ctx: BookContext; state: RatingState }) {
  const { book, member, dict, locale } = ctx;
  const r = dict.ratings;
  const summary = state.revealed ? (await ratingSummaries([book.id])).get(book.id) : undefined;

  return (
    // Where home's "Rate it" and the reminders to rate lead (#rating):
    // it takes the focus on arrival.
    <section id="rating" tabIndex={-1} aria-labelledby="rating-title" className="flex scroll-mt-4 flex-col gap-3 rounded-md outline-none focus:outline-2 focus:outline-offset-4 focus:outline-solid focus:outline-ring">
      <ScrollToHash targetId="rating" focus />
      <h2 id="rating-title" className="border-b border-foreground pb-1.5 font-serif text-lg font-bold">
        {r.title}
      </h2>
      {!state.revealed ? (
        <>
          <p>
            {state.rated === 0
              ? r.ratedNone
              : fmt(state.rated === 1 ? r.ratedOne : r.ratedOther, { count: state.rated, total: state.raters })}
          </p>
          {/* When it reveals by itself (decided 2026-12-02): how many have
              rated, never who is missing. */}
          {state.deadline && <Deadline deadline={state.deadline} dict={dict} locale={locale} />}
        </>
      ) : (
        <>
          {summary?.club && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span aria-hidden className="text-xs font-bold tracking-widest uppercase">
                {r.clubLabel}
              </span>
              <RatingBar
                score={summary.club.average}
                text={formatScore(locale, summary.club.average)}
                label={fmt(r.clubScore, { score: formatScore(locale, summary.club.average) })}
              />
              <span className="text-sm text-muted-foreground">
                {fmt(summary.club.count === 1 ? r.clubCountOne : r.clubCountOther, { count: summary.club.count })}
              </span>
            </p>
          )}
          {summary?.later && (
            <p className="text-muted-foreground">
              {fmt(summary.later.count === 1 ? r.laterOne : r.laterOther, {
                count: summary.later.count,
                score: formatScore(locale, summary.later.average),
              })}
            </p>
          )}
          <Who title={r.whoClub} rows={state.club} />
          <Who title={r.whoLater} rows={state.later} />
        </>
      )}
      <Mine state={state} dict={dict} />
      {state.note && <p className="text-sm text-muted-foreground">{r[state.note]}</p>}
      {state.canRate && <ScoreForm state={state} dict={dict} />}
      {!state.revealed && member.isAdmin && state.clubRatings > 0 && (
        <AdminStep
          bookId={book.id}
          action={revealRatings}
          copy={{ open: r.reveal, warning: r.revealWarning, confirm: r.revealConfirm }}
          dict={dict}
        />
      )}
      {member.isAdmin && state.canHide && (
        <AdminStep
          bookId={book.id}
          action={hideRatingsAgain}
          copy={{ open: r.hide, warning: r.hideWarning, confirm: r.hideConfirm }}
          dict={dict}
        />
      )}
    </section>
  );
}

// "Se revelan en la quedada, el sábado 14 de diciembre", or "el 31 de
// diciembre" without a meetup, and that nobody sees them before unless
// everyone rates. Past the deadline with no score yet, the first one
// reveals them.
function Deadline({
  deadline,
  dict,
  locale,
}: {
  deadline: NonNullable<RatingState["deadline"]>;
  dict: Dictionary;
  locale: Locale;
}) {
  const r = dict.ratings;
  const date = formatDayMonth(locale, deadline.day);
  return (
    <>
      <p>
        {deadline.passed
          ? r.deadlinePassed
          : deadline.meetup
            ? fmt(r.deadlineMeetup, { weekday: formatWeekday(locale, deadline.day), date })
            : fmt(r.deadlineDate, { date })}
      </p>
      <p className="text-sm text-muted-foreground">{r.blindHint}</p>
    </>
  );
}

// Your own score: changeable until the reveal (blind), fixed after it,
// changeable any time as a later reading.
function Mine({ state, dict }: { state: RatingState; dict: Dictionary }) {
  const r = dict.ratings;
  // After the reveal a club score is in the list of who gave what.
  if (!state.mine || (state.revealed && !state.mine.later)) return null;
  const template = state.mine.later
    ? r.yourLaterScore
    : !state.revealed && state.canRate
      ? r.yourScore
      : r.yourClubScore;
  return <p className="font-medium">{fmt(template, { score: state.mine.score })}</p>;
}

// After the reveal, who gave what (like a vote's stamps): ruled lines,
// your own name in stamp.
function Who({ title, rows }: { title: string; rows: RatingRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">{title}</h3>
      <ul className="border-y border-rule">
        {rows.map((row) => (
          <li key={row.id} className="flex items-baseline justify-between gap-3 border-b border-rule py-2 last:border-b-0">
            <span className={cn(row.mine && "font-bold text-stamp")}>
              {row.avatar && <span aria-hidden>{row.avatar} </span>}
              {row.name}
            </span>
            <span className="font-bold tabular-nums">{row.score}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Ten native radios drawn as stamps: the one you pick is stamped.
function ScoreForm({ state, dict }: { state: RatingState; dict: Dictionary }) {
  const r = dict.ratings;
  return (
    // Remounted with a new score, so the checked stamp follows the save.
    <ComposeForm
      key={state.mine?.score ?? 0}
      action={rateBook}
      hidden={{ bookId: state.bookId }}
      submitLabel={state.mine ? r.resubmit : r.submit}
      messages={{
        invalidForm: r.invalidForm,
        notAllowed: r.notAllowed,
        revealed: r.revealed,
        notSaved: r.notSaved,
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-bold">{r.legend}</legend>
        <div className="grid grid-cols-5 gap-2">
          {SCORES.map((n) => (
            <label key={n} className="relative">
              <input
                type="radio"
                name="score"
                value={n}
                required
                defaultChecked={state.mine?.score === n}
                className="peer absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
              />
              <span
                className={cn(
                  "pointer-events-none flex h-12 items-center justify-center rounded-sm border-[1.5px] border-foreground bg-card text-lg font-bold tabular-nums",
                  // Not by colour alone: the picked one also gets a
                  // second ink frame (and a tilt, with motion allowed).
                  "peer-checked:border-stamp peer-checked:bg-stamp peer-checked:text-stamp-foreground peer-checked:outline-2 peer-checked:outline-offset-2 peer-checked:outline-foreground peer-checked:motion-safe:-rotate-3",
                  "peer-focus-visible:ring-3 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
                )}
              >
                {n}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </ComposeForm>
  );
}

// For admins, after confirming here: reveal it before everyone has rated,
// or (2026-12-02) make a revealed one blind again.
function AdminStep({
  bookId,
  action,
  copy,
  dict,
}: {
  bookId: string;
  action: (formData: FormData) => Promise<void>;
  copy: { open: string; warning: string; confirm: string };
  dict: Dictionary;
}) {
  const r = dict.ratings;
  return (
    <details className="mt-1">
      <summary
        className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}
      >
        {copy.open}
      </summary>
      <div className="mt-3 flex flex-col items-start gap-3 rounded-md border-2 border-dashed border-destructive p-3">
        <p>{copy.warning}</p>
        <div className="flex flex-wrap gap-3">
          <RefreshForm action={action}>
            <input type="hidden" name="bookId" value={bookId} />
            <Button type="submit" variant="destructive">
              {copy.confirm}
            </Button>
          </RefreshForm>
          <CancelButton label={r.keep} />
        </div>
      </div>
    </details>
  );
}
