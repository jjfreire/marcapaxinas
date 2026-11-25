import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Bare } from "@/components/shell";
import { PageSkeleton, Title } from "@/components/blocks";
import { db } from "@/db";
import { loginLinks, members } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { getDictionary, getLocale } from "@/i18n";
import { getCurrentMember, hashToken } from "@/lib/auth";

import { LoginForm } from "./login-form";

export default function LoginPage({ params }: PageProps<"/[lang]/login/[token]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Login params={params} />
    </Suspense>
  );
}

async function Login({ params }: Pick<PageProps<"/[lang]/login/[token]">, "params">) {
  const { token } = await params;
  const [dict, locale, current] = await Promise.all([
    getDictionary(),
    getLocale(),
    getCurrentMember(),
  ]);
  if (current) redirect(`/${locale}`);

  await connection();
  // Only shows whose link it is; using it happens in the Server Action.
  const [link] = await db
    .select({ name: members.name })
    .from(loginLinks)
    .innerJoin(members, eq(loginLinks.memberId, members.id))
    .where(
      and(
        eq(loginLinks.tokenHash, hashToken(token)),
        isNull(loginLinks.usedAt),
        gt(loginLinks.expiresAt, new Date()),
        // A removed member's links are deleted; this is the backstop.
        isNull(members.removedAt),
      ),
    )
    .limit(1);

  return (
    <Bare>
      <Title>{dict.login.title}</Title>
      {link ? (
        <>
          <p className="text-muted-foreground">{fmt(dict.login.body, { name: link.name })}</p>
          <LoginForm dict={dict.login} locale={locale} token={token} />
        </>
      ) : (
        <p className="text-muted-foreground">{dict.login.invalid}</p>
      )}
    </Bare>
  );
}
