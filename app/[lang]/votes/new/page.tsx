import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { pick } from "@/i18n/config";
import { countMembers, currentMonth, renderNow } from "@/lib/data";
import { MIN_VOTE_MEMBERS } from "@/lib/votes";
import { meetingFormat, monthNames, nextMonth } from "@/lib/format";
import { memberPage } from "@/lib/page";
import { wallDaysAhead } from "@/lib/zoned";

import { VoteForm } from "./vote-form";

export default function NewVotePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewVote />
    </Suspense>
  );
}

function NewVote() {
  return memberPage(
    async ({ club, dict, locale }) => {
      const [members, month] = await Promise.all([countMembers(), currentMonth(club.timeZone)]);
      if (members < MIN_VOTE_MEMBERS) {
        return (
          <>
            <Title back={{ href: `/${locale}/club`, label: dict.clubPage.backToClub }}>{dict.votes.newTitle}</Title>
            <Panel>
              <p>{dict.votes.tooFewMembers}</p>
            </Panel>
          </>
        );
      }
      const now = await renderNow();
      // The winner is usually read next month.
      const next = nextMonth(month);
      return (
        <>
          <Title back={{ href: `/${locale}/club`, label: dict.clubPage.backToClub }}>{dict.votes.newTitle}</Title>
          <p className="text-muted-foreground">{dict.votes.newHelp}</p>
          <Panel>
            <VoteForm
              dict={{
                votes: pick(dict.votes, [
                  "alreadyOpen",
                  "month",
                  "submitOpen",
                  "suggestUntil",
                  "tooFewMembers",
                  "voteUntil",
                  "zoneNote",
                ]),
                book: pick(dict.book, ["year"]),
                common: dict.common,
              }}
              locale={locale}
              initial={{
                month: next,
                suggestUntil: wallDaysAhead(now, club.timeZone, 7, 22),
                voteUntil: wallDaysAhead(now, club.timeZone, 14, 22),
              }}
              monthNames={monthNames(locale)}
              meetingFormat={meetingFormat(locale)}
              currentYear={Number(month.slice(0, 4))}
              zone={club.timeZone}
            />
          </Panel>
        </>
      );
    },
    { adminOnly: true },
  );
}
