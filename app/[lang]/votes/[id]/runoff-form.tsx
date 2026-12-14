"use client";

import { useActionState } from "react";

import { MeetingAtField } from "@/components/meeting-at-field";
import { fmt, type Locale, messageFor } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { FormState } from "@/lib/forms";
import type { MeetingFormat } from "@/lib/format";

import { openRunoff, type OpenRunoffError } from "../actions";

// Inside the confirm box under a tie (2026-12-13), as what it says: until
// when the second round votes (3 days ahead at 22:00 by default, in the
// club's zone). The box's "Sí, abrir la segunda vuelta" submits it
// (`form=RUNOFF_FORM`).
export const RUNOFF_FORM = "runoff";

export function RunoffForm({
  voteId,
  locale,
  initial,
  format,
  zone,
  dict,
}: {
  voteId: string;
  locale: Locale;
  initial: string;
  format: MeetingFormat;
  zone: string;
  dict: {
    votes: Pick<Dictionary["votes"], "voteUntil" | "zoneNote" | "runoffWarning" | "notTied">;
    common: Dictionary["common"];
  };
}) {
  const [state, action] = useActionState<FormState<OpenRunoffError>, FormData>(openRunoff, {});
  const key = state.fields?.voteUntil;
  const formError = messageFor(state.error, {
    forbidden: dict.common.forbidden,
    notTied: dict.votes.notTied,
    invalidForm: dict.common.invalidForm,
  });
  return (
    <form id={RUNOFF_FORM} action={action} className="flex w-full flex-col gap-3">
      <p className="break-words">{dict.votes.runoffWarning}</p>
      <input type="hidden" name="voteId" value={voteId} />
      <input type="hidden" name="lang" value={locale} />
      <MeetingAtField
        id="voteUntil"
        label={dict.votes.voteUntil}
        preview="{date}"
        format={format}
        initial={initial}
        error={key ? dict.common[key] : undefined}
      />
      <p className="-mt-1 text-sm text-muted-foreground">{fmt(dict.votes.zoneNote, { zone: zone.replaceAll("_", " ") })}</p>
      {formError && !key && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
    </form>
  );
}
