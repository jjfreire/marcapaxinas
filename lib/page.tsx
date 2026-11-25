import "server-only";

import type { ReactNode } from "react";

import { Bare, Shell } from "@/components/shell";
import { Card, Title } from "@/components/ui";
import { getDictionary, getLocale } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { getCurrentMember, type Member } from "@/lib/auth";
import { getClub, type Club } from "@/lib/data";

type Context = { member: Member; club: Club; dict: Dictionary; locale: Locale };

// Renders `render(ctx)` inside the app shell for a logged-in member, or
// the "you need an invite" screen otherwise. Call it inside <Suspense>.
export async function memberPage(
  render: (ctx: Context) => Promise<ReactNode> | ReactNode,
  { adminOnly = false } = {},
) {
  // Read the session before touching the database: the cookie read is what
  // makes the render request-time, so no query runs while prerendering
  // (`next build` has no database to talk to).
  const [dict, locale, member] = await Promise.all([
    getDictionary(),
    getLocale(),
    getCurrentMember(),
  ]);
  const club = member ? await getClub() : null;
  if (!member || !club) {
    return (
      <Bare>
        <Title>{dict.welcome.title}</Title>
        <p className="text-muted">{dict.welcome.body}</p>
      </Bare>
    );
  }
  const ctx = { member, club, dict, locale };
  return (
    <Shell member={member} dict={dict} locale={locale} clubName={club.name}>
      {adminOnly && !member.isAdmin ? (
        <Card>
          <p>{dict.common.forbidden}</p>
        </Card>
      ) : (
        await render(ctx)
      )}
    </Shell>
  );
}
