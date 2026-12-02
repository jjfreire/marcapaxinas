import { cn } from "cn";
import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { SourceLink } from "@/components/source-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { localeNames, locales } from "@/i18n/config";
import { leaveContext } from "@/lib/members";
import { getPrefs } from "@/lib/notify";
import { memberPage } from "@/lib/page";
import { APP_VERSION } from "@/lib/source";

import { leave, logout, setLanguage } from "./actions";
import { CancelButton } from "../club/cancel-button";
import { DeviceLink } from "./device-link";
import { NotificationTypes, PushDevice } from "./push-settings";

const dangerSummary = cn(
  buttonVariants({ variant: "destructive" }),
  "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
);
const confirmBox = "mt-3 flex flex-col gap-3 rounded-md border-2 border-dashed border-destructive p-3";

export default function MePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Me />
    </Suspense>
  );
}

function Me() {
  return memberPage(async ({ member, dict, locale }) => {
    const [{ alone, lastAdmin }, prefs] = await Promise.all([leaveContext(member.id), getPrefs(member.id)]);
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

        <Panel className="flex flex-col gap-3">
          <h2 className="font-medium">{dict.notify.settingsTitle}</h2>
          <PushDevice copy={dict.notify} locale={locale} />
        </Panel>

        <Panel className="flex flex-col gap-3">
          <h2 className="font-medium">{dict.notify.typesTitle}</h2>
          <NotificationTypes copy={dict.notify} saved={dict.common.saved} failed={dict.notify.typesFailed} initial={prefs} />
        </Panel>

        {/* Last, in red, each saying what it does before it's done:
            logging out locks this device out until a one-time link, and
            leaving can't be undone. Two steps, no browser dialog. */}
        <section aria-labelledby="exit-title" className="mt-6 flex flex-col gap-6">
          <h2 id="exit-title" className="border-b border-foreground pb-1.5 font-serif text-lg font-bold">
            {dict.me.exitTitle}
          </h2>
          <div className="flex flex-col gap-2">
            <h3 className="font-medium">{dict.me.logout}</h3>
            <p className="text-sm text-muted-foreground">{dict.me.logoutHelp}</p>
            <details className="w-full">
              <summary className={dangerSummary}>{dict.me.logoutOpen}</summary>
              <form action={logout} className={confirmBox}>
                <input type="hidden" name="lang" value={locale} />
                <Button type="submit" variant="destructive" className="h-auto min-h-11 w-full py-2 whitespace-normal">
                  {dict.me.logoutConfirm}
                </Button>
                <CancelButton label={dict.me.leaveCancel} />
              </form>
            </details>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="font-medium">{dict.me.leaveTitle}</h3>
            {alone ? (
              <p className="text-sm text-muted-foreground">{dict.me.leaveAlone}</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  {dict.me.leaveHelp} {dict.me.leaveWarning}
                </p>
                <details className="w-full">
                  <summary className={dangerSummary}>{dict.me.leave}</summary>
                  <form action={leave} className={confirmBox}>
                    {member.isAdmin && lastAdmin && <p>{dict.me.leaveLastAdmin}</p>}
                    <input type="hidden" name="lang" value={locale} />
                    <Button type="submit" variant="destructive" className="h-auto min-h-11 w-full py-2 whitespace-normal">
                      {dict.me.leaveConfirm}
                    </Button>
                    <CancelButton label={dict.me.leaveCancel} />
                  </form>
                </details>
              </>
            )}
          </div>
        </section>

        {/* What runs here and where its source is (AGPL-3.0 §13). */}
        <footer className="mt-6 flex flex-col border-t border-rule pt-3 text-sm text-muted-foreground">
          <p className="flex flex-wrap gap-x-3">
            <span>marcapaxinas {APP_VERSION}</span>
            <span>{dict.source.license}</span>
          </p>
          <SourceLink copy={dict.source} />
        </footer>
      </>
    );
  });
}
