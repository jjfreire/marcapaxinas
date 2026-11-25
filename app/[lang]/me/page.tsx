import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { Button } from "@/components/ui/button";
import { localeNames, locales } from "@/i18n/config";
import { memberPage } from "@/lib/page";

import { logout, setLanguage } from "./actions";
import { DeviceLink } from "./device-link";

export default function MePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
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

      <Panel className="flex flex-col gap-3">
        <h2 className="font-medium">{dict.me.language}</h2>
        <div className="flex flex-wrap gap-2">
          {locales.map((code) => (
            <form key={code} action={setLanguage}>
              <input type="hidden" name="lang" value={code} />
              <Button
                type="submit"
                variant="outline"
                aria-pressed={code === locale}
                className="aria-pressed:border-primary aria-pressed:bg-accent"
              >
                {localeNames[code]}
              </Button>
            </form>
          ))}
        </div>
      </Panel>

      <Panel className="flex flex-col gap-3">
        <h2 className="font-medium">{dict.me.devices}</h2>
        <DeviceLink dict={dict.me} locale={locale} />
      </Panel>

      <form action={logout}>
        <input type="hidden" name="lang" value={locale} />
        <Button type="submit" variant="link" className="px-0 text-muted-foreground">
          {dict.me.logout}
        </Button>
      </form>
    </>
  ));
}
