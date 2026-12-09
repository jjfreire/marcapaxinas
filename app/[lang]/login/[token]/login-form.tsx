"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { type Locale, messageFor } from "@/i18n/config";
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
  const [state, action, pending] = useActionState<FormState<"invalid">, FormData>(consumeLoginLink, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="token" value={token} />
      {state.error && <p className="text-sm text-destructive">{messageFor(state.error, { invalid: dict.invalid })}</p>}
      <Button type="submit" disabled={pending}>
        {dict.submit}
      </Button>
    </form>
  );
}
