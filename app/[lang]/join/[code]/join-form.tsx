"use client";

import { useActionState } from "react";

import { buttonClass, Field, inputClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { avatars } from "@/lib/avatars";
import type { FormState } from "@/lib/forms";

import { join } from "./actions";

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
  const [state, action, pending] = useActionState<FormState, FormData>(join, {});
  const fieldError = (name: string) => {
    const key = state.fields?.[name];
    return key ? dict.common[key] : undefined;
  };
  const formError =
    state.error === "invalidInvite" ? dict.join.invalidInvite : state.error && dict.common.invalidForm;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="code" value={code} />
      {isFirst && (
        <Field label={dict.join.clubName} error={fieldError("clubName")}>
          <input name="clubName" required maxLength={60} className={inputClass} />
        </Field>
      )}
      <Field label={dict.join.name} error={fieldError("name")}>
        <input name="name" required maxLength={40} autoComplete="given-name" className={inputClass} />
      </Field>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">{dict.join.avatar}</legend>
        <div className="grid grid-cols-6 gap-2">
          {avatars.map((avatar, i) => (
            <label
              key={avatar}
              className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border border-line bg-card text-2xl has-checked:border-accent has-checked:bg-accent-soft"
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
      </fieldset>
      {formError && <p className="text-sm text-accent">{formError}</p>}
      <button type="submit" disabled={pending} className={buttonClass}>
        {dict.join.submit}
      </button>
    </form>
  );
}
