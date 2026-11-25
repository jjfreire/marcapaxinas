"use client";

import { useActionState } from "react";

import { buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { FormState } from "@/lib/forms";

import { consumeLoginLink } from "./actions";

export function LoginForm({
  dict,
  locale,
  token,
}: {
  dict: Dictionary["login"];
  locale: Locale;
  token: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(consumeLoginLink, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="token" value={token} />
      {state.error && <p className="text-sm text-accent">{dict.invalid}</p>}
      <button type="submit" disabled={pending} className={buttonClass}>
        {dict.submit}
      </button>
    </form>
  );
}
