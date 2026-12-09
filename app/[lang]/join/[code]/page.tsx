import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Bare, PageSkeleton, Title } from "@/components/blocks";
import { getDictionary, getLocale } from "@/i18n";
import { getCurrentMember } from "@/lib/auth";
import { isValidInviteCode } from "@/lib/invite";
import { countMembers } from "@/lib/data";

import { JoinForm } from "./join-form";

export default function JoinPage({ params }: PageProps<"/[lang]/join/[code]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Join params={params} />
    </Suspense>
  );
}

async function Join({ params }: Pick<PageProps<"/[lang]/join/[code]">, "params">) {
  const { code } = await params;
  const [dict, locale, member] = await Promise.all([
    getDictionary(),
    getLocale(),
    getCurrentMember(),
  ]);
  if (member) redirect(`/${locale}`);

  if (!(await isValidInviteCode(code))) {
    return (
      <Bare>
        <Title>{dict.join.title}</Title>
        <p className="text-muted-foreground">{dict.join.invalidInvite}</p>
      </Bare>
    );
  }

  const isFirst = (await countMembers()) === 0;
  return (
    <Bare>
      <Title>{isFirst ? dict.join.titleFirst : dict.join.title}</Title>
      {isFirst && <p className="text-muted-foreground">{dict.join.firstHelp}</p>}
      <JoinForm
        dict={{ join: dict.join, common: dict.common }}
        locale={locale}
        code={code}
        isFirst={isFirst}
      />
    </Bare>
  );
}
