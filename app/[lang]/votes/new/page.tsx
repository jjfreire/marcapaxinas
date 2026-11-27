import { connection } from "next/server";
import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { countMembers, currentMonth } from "@/lib/data";
import { meetingFormat, monthNames } from "@/lib/format";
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
      const [members, month] = await Promise.all([countMembers(), currentMonth()]);
      if (members < 3) {
        return (
          <>
            <Title>{dict.votes.newTitle}</Title>
            <Panel>
              <p>{dict.votes.tooFewMembers}</p>
            </Panel>
          </>
        );
      }
      await connection();
      const now = new Date();
      // The winner is usually read next month.
      const [y, m] = month.split("-").map(Number);
      const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
      return (
        <>
          <Title>{dict.votes.newTitle}</Title>
          <p className="text-muted-foreground">{dict.votes.newHelp}</p>
          <Panel>
            <VoteForm
              dict={{ votes: dict.votes, book: dict.book, common: dict.common }}
              locale={locale}
              initial={{
                month: next,
                suggestUntil: wallDaysAhead(now, club.timeZone, 7, 22),
                voteUntil: wallDaysAhead(now, club.timeZone, 14, 22),
              }}
              monthNames={monthNames(locale)}
              meetingFormat={meetingFormat(locale)}
              currentYear={y}
              zone={club.timeZone}
            />
          </Panel>
        </>
      );
    },
    { adminOnly: true },
  );
}
