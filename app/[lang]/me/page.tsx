import { cn } from "cn";
import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { Button, buttonVariants } from "@/components/ui/button";
import { localeNames, locales } from "@/i18n/config";
import { leaveContext } from "@/lib/members";
import { memberPage } from "@/lib/page";

import { leave, logout, setLanguage } from "./actions";
import { CancelButton } from "../club/cancel-button";
import { DeviceLink } from "./device-link";

export default function MePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Me />
    </Suspense>
  );
}

function Me() {
  return memberPage(async ({ member, dict, locale }) => {
    const { alone, lastAdmin } = await leaveContext(member.id);
    return (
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

        <Panel className="mt-4 flex flex-col gap-3">
          <h2 className="font-medium">{dict.me.leaveTitle}</h2>
          {alone ? (
            <p className="text-sm text-muted-foreground">{dict.me.leaveAlone}</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{dict.me.leaveHelp}</p>
              {/* Two steps, no browser dialog: the button only opens the
                  confirmation, which says what happens. */}
              <details className="w-full">
                <summary
                  className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}
                >
                  {dict.me.leave}
                </summary>
                <form action={leave} className="mt-3 flex flex-col gap-3 rounded-md border-2 border-dashed border-stamp p-3">
                  <p>{dict.me.leaveWarning}</p>
                  {member.isAdmin && lastAdmin && <p>{dict.me.leaveLastAdmin}</p>}
                  <input type="hidden" name="lang" value={locale} />
                  <Button type="submit" className="h-auto min-h-11 w-full py-2 whitespace-normal">
                    {dict.me.leaveConfirm}
                  </Button>
                  <CancelButton label={dict.me.leaveCancel} />
                </form>
              </details>
            </>
          )}
        </Panel>
      </>
    );
  });
}
