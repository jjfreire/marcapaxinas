import { cn } from "cn";
import Link from "next/link";

import { Kicker } from "@/components/blocks";
import { buttonVariants } from "@/components/ui/button";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { formatDeadline, formatDeadlineDay, formatMonthInText } from "@/lib/format";
import type { Phase, Vote } from "@/lib/votes";

// A vote running or waiting for its winner (home and Club): flat on the
// paper under an ink rule (cards are only for books), its state in stamp
// red.
export function VoteCard({
  vote,
  phase,
  zone,
  dict,
  locale,
}: {
  vote: Vote;
  phase: Phase;
  zone: string;
  dict: Dictionary;
  locale: Locale;
}) {
  const v = dict.votes;
  const [state, line] =
    phase === "call"
      ? [
          v.kickerCall,
          fmt(v.homeCall, {
            date: formatDeadline(locale, vote.suggestUntil, zone),
            // With its month, in case voting ends in the next one.
            voteDay: formatDeadlineDay(locale, vote.voteUntil, zone),
          }),
        ]
      : phase === "voting"
        ? [v.kickerVoting, fmt(v.homeVoting, { date: formatDeadline(locale, vote.voteUntil, zone) })]
        : [v.kickerClosed, v.homeClosed];
  return (
    <section aria-labelledby={`vote-${vote.id}`} className="flex flex-col gap-1.5 border-t-2 border-foreground pt-2">
      <Kicker className="text-stamp">{state}</Kicker>
      <h2 id={`vote-${vote.id}`} className="font-serif text-lg leading-snug font-bold">
        {fmt(vote.runoffOf ? v.runoffTitle : v.title, { month: formatMonthInText(locale, vote.month) })}
      </h2>
      <p>{line}</p>
      <Link href={`/${locale}/votes/${vote.id}`} className={cn(buttonVariants({ variant: "outline" }), "mt-1 self-start")}>
        {v.goToVote}
      </Link>
    </section>
  );
}
