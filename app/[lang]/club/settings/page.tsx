import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { memberPage } from "@/lib/page";
import { timeZones } from "@/lib/zoned";

import { ClubForm } from "./club-form";

export default function ClubPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ClubSettings />
    </Suspense>
  );
}

function ClubSettings() {
  return memberPage(
    ({ club, dict, locale }) => (
      <>
        <Title back={{ href: `/${locale}/club`, label: dict.clubPage.backToClub }}>{dict.club.title}</Title>
        <Panel>
          <ClubForm
            dict={{ club: dict.club, common: dict.common, units: dict.units }}
            initial={{
              name: club.name,
              anchorUnit: club.anchorUnit,
              editWindowMinutes: club.editWindowMinutes,
              booksAddedBy: club.booksAddedBy,
              timeZone: club.timeZone,
            }}
            // The stored zone even if the runtime lists it under another
            // name (an alias), so saving never changes it silently.
            timeZones={timeZones().includes(club.timeZone) ? timeZones() : [club.timeZone, ...timeZones()]}
          />
        </Panel>
      </>
    ),
    { adminOnly: true },
  );
}
