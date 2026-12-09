import { Suspense } from "react";

import { PageSkeleton, Panel, Title } from "@/components/blocks";
import { SourceLink } from "@/components/source-link";
import { Confirm, ConfirmButton } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { localeNames, locales, pick } from "@/i18n/config";
import { leaveContext } from "@/lib/members";
import { getPrefs } from "@/lib/notify";
import { memberPage } from "@/lib/page";
import { APP_VERSION } from "@/lib/source";

import { leave, logout, setLanguage } from "./actions";
import { DeviceLink } from "./device-link";
import { NotificationTypes, PushDevice } from "./push-settings";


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
          <PushDevice
            copy={pick(dict.notify, [
              "disable",
              "enable",
              "sendTest",
              "settingsHelp",
              "stateDenied",
              "stateError",
              "stateInstall",
              "stateOff",
              "stateOn",
              "stateUnsupported",
              "testFailed",
              "testSent",
            ])}
            locale={locale}
          />
        </Panel>

        <Panel className="flex flex-col gap-3">
          <h2 className="font-medium">{dict.notify.typesTitle}</h2>
          <NotificationTypes
            copy={pick(dict.notify, ["types", "typesHelp", "typesSave"])}
            saved={dict.common.saved}
            failed={dict.notify.typesFailed}
            initial={prefs}
          />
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
            <Confirm
              tone="danger"
              trigger={dict.me.logoutOpen}
              cancel={dict.me.leaveCancel}
              className="w-full"
            >
              <form action={logout}>
                <input type="hidden" name="lang" value={locale} />
                <ConfirmButton tone="danger">{dict.me.logoutConfirm}</ConfirmButton>
              </form>
            </Confirm>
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
                <Confirm
                  tone="danger"
                  trigger={dict.me.leave}
                  warning={member.isAdmin && lastAdmin ? dict.me.leaveLastAdmin : undefined}
                  cancel={dict.me.leaveCancel}
                  className="w-full"
                >
                  <form action={leave}>
                    <input type="hidden" name="lang" value={locale} />
                    <ConfirmButton tone="danger">{dict.me.leaveConfirm}</ConfirmButton>
                  </form>
                </Confirm>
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
