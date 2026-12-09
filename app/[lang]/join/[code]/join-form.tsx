"use client";

import { useActionState, useSyncExternalStore } from "react";

import { FormField } from "@/components/blocks";
import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type Locale, messageFor } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { avatars } from "@/lib/avatars";
import type { FormState } from "@/lib/forms";

import { join, type JoinError } from "./actions";
import { fieldLimits } from "@/lib/limits";

export function JoinForm({
  dict,
  locale,
  code,
  isFirst,
}: {
  dict: Pick<Dictionary, "join" | "common">;
  locale: Locale;
  code: string;
  isFirst: boolean;
}) {
  const [state, action, pending] = useActionState<FormState<JoinError>, FormData>(join, {});
  // A new club takes its creator's time zone (the club setting). Empty
  // while server-rendering, whose zone may differ; the action then keeps
  // the default.
  const timeZone = useSyncExternalStore(
    noSubscription,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "",
  );
  const fieldError = (name: string) => {
    if (name === "name" && state.error === "nameTaken") return dict.join.nameTaken;
    const key = state.fields?.[name];
    return key ? dict.common[key] : undefined;
  };
  const formError = messageFor(state.error, {
    invalidInvite: dict.join.invalidInvite,
    invalidForm: dict.common.invalidForm,
    // Said by the name field.
    nameTaken: dict.common.invalidForm,
  });

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="code" value={code} />
      {isFirst && <input type="hidden" name="timeZone" value={timeZone} />}
      {isFirst && (
        <FormField id="clubName" label={dict.join.clubName} error={fieldError("clubName")}>
          <Input id="clubName" name="clubName" required maxLength={fieldLimits.clubName} />
        </FormField>
      )}
      <FormField id="name" label={dict.join.name} error={fieldError("name")}>
        <Input id="name" name="name" required maxLength={fieldLimits.memberName} autoComplete="given-name" />
      </FormField>
      <FieldSet>
        <FieldLegend variant="label">{dict.join.avatar}</FieldLegend>
        <div className="grid grid-cols-6 gap-2">
          {avatars.map((avatar, i) => (
            <label
              key={avatar}
              className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-2xl has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="avatar"
                value={avatar}
                defaultChecked={i === 0}
                className="sr-only"
              />
              {avatar}
            </label>
          ))}
        </div>
      </FieldSet>
      {formError && <p className="text-sm text-destructive">{formError}</p>}
      <Button type="submit" disabled={pending}>
        {dict.join.submit}
      </Button>
    </form>
  );
}

const noSubscription = () => () => {};
