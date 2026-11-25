import { Suspense } from "react";

import { Card, secondaryButtonClass, Skeleton, Title } from "@/components/ui";
import { localeNames, locales } from "@/i18n/config";
import { memberPage } from "@/lib/page";

import { logout, setLanguage } from "./actions";
import { DeviceLink } from "./device-link";

export default function MePage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Me />
    </Suspense>
  );
}

function Me() {
  return memberPage(({ member, dict, locale }) => (
    <>
      <Title>
        {member.avatar} {member.name}
      </Title>

      <Card className="flex flex-col gap-3">
        <h2 className="font-medium">{dict.me.language}</h2>
        <div className="flex flex-wrap gap-2">
          {locales.map((code) => (
            <form key={code} action={setLanguage}>
              <input type="hidden" name="lang" value={code} />
              <button
                type="submit"
                aria-pressed={code === locale}
                className={`${secondaryButtonClass} aria-pressed:border-accent aria-pressed:bg-accent-soft`}
              >
                {localeNames[code]}
              </button>
            </form>
          ))}
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-medium">{dict.me.devices}</h2>
        <DeviceLink dict={dict.me} locale={locale} />
      </Card>

      <form action={logout}>
        <input type="hidden" name="lang" value={locale} />
        <button type="submit" className="text-sm text-muted underline">
          {dict.me.logout}
        </button>
      </form>
    </>
  ));
}
