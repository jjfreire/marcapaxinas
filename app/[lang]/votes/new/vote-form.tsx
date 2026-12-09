"use client";

import { useActionState } from "react";

import { MeetingAtField } from "@/components/meeting-at-field";
import { MonthField } from "@/components/month-field";
import { Button } from "@/components/ui/button";
import { fmt, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { FormState } from "@/lib/forms";
import type { MeetingFormat } from "@/lib/format";

import { openVote } from "../actions";

// Opening a vote: the month its winner is read, and the two deadlines as
// a day and a time in the club's zone (7 and 14 days ahead at 22:00 by
// default). Each is written out under its picker in the app's language.
export function VoteForm({
  dict,
  locale,
  initial,
  monthNames,
  meetingFormat,
  currentYear,
  zone,
}: {
  dict: {
    votes: Pick<
      Dictionary["votes"],
      "alreadyOpen" | "month" | "submitOpen" | "suggestUntil" | "tooFewMembers" | "voteUntil" | "zoneNote"
    >;
    book: Pick<Dictionary["book"], "year">;
    common: Dictionary["common"];
  };
  locale: Locale;
  initial: { month: string; suggestUntil: string; voteUntil: string };
  monthNames: string[];
  meetingFormat: MeetingFormat;
  currentYear: number;
  zone: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(openVote, {});
  const fieldError = (name: string) => {
    const key = state.fields?.[name];
    return key ? dict.common[key] : undefined;
  };
  const formError =
    state.error === "forbidden"
      ? dict.common.forbidden
      : state.error === "tooFewMembers"
        ? dict.votes.tooFewMembers
        : state.error === "alreadyOpen"
          ? dict.votes.alreadyOpen
          : state.error && dict.common.invalidForm;

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="lang" value={locale} />
      <MonthField
        initial={initial.month}
        names={monthNames}
        currentYear={currentYear}
        labels={{ month: dict.votes.month, year: dict.book.year }}
        error={fieldError("month")}
      />
      <MeetingAtField
        id="suggestUntil"
        label={dict.votes.suggestUntil}
        preview="{date}"
        format={meetingFormat}
        initial={initial.suggestUntil}
        error={fieldError("suggestUntil")}
      />
      <MeetingAtField
        id="voteUntil"
        label={dict.votes.voteUntil}
        preview="{date}"
        format={meetingFormat}
        initial={initial.voteUntil}
        error={fieldError("voteUntil")}
      />
      <p className="-mt-2 text-sm text-muted-foreground">{fmt(dict.votes.zoneNote, { zone: zone.replaceAll("_", " ") })}</p>
      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {dict.votes.submitOpen}
      </Button>
    </form>
  );
}
