import { Suspense } from "react";

import { Card, Skeleton, Title } from "@/components/ui";
import { memberPage } from "@/lib/page";

import { ClubForm } from "./club-form";

export default function ClubPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <ClubSettings />
    </Suspense>
  );
}

function ClubSettings() {
  return memberPage(
    ({ club, dict }) => (
      <>
        <Title>{dict.club.title}</Title>
        <Card>
          <ClubForm
            dict={{ club: dict.club, common: dict.common, units: dict.units }}
            initial={{
              name: club.name,
              anchorUnit: club.anchorUnit,
              editWindowMinutes: club.editWindowMinutes,
            }}
          />
        </Card>
      </>
    ),
    { adminOnly: true },
  );
}
