"use client";

import { useActionState } from "react";

import { FormField } from "@/components/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { Club } from "@/lib/data";
import type { FormState } from "@/lib/forms";
import type { AnchorUnit } from "@/lib/format";

import { saveClub, type SaveClubError } from "./actions";
import { fieldLimits } from "@/lib/limits";
import { messageFor } from "@/i18n/config";

const units: AnchorUnit[] = ["chapter", "page", "percent"];
const bookAdders: Club["booksAddedBy"][] = ["everyone", "admins"];

export function ClubForm({
  dict,
  initial,
  timeZones,
}: {
  dict: Pick<Dictionary, "club" | "common" | "units">;
  initial: {
    name: string;
    anchorUnit: AnchorUnit;
    editWindowMinutes: number;
    booksAddedBy: Club["booksAddedBy"];
    timeZone: string;
  };
  timeZones: string[];
}) {
  const [state, action, pending] = useActionState<FormState<SaveClubError>, FormData>(saveClub, {});
  const fieldError = (name: string) => {
    const key = state.fields?.[name];
    return key ? dict.common[key] : undefined;
  };
  const message = state.ok
    ? dict.common.saved
    : messageFor(state.error, { forbidden: dict.common.forbidden, invalidForm: dict.common.invalidForm });

  return (
    <form action={action} className="flex flex-col gap-5">
      <FormField id="name" label={dict.club.name} error={fieldError("name")}>
        <Input id="name" name="name" required maxLength={fieldLimits.clubName} defaultValue={initial.name} />
      </FormField>
      <FormField
        id="anchorUnit"
        label={dict.club.anchorUnit}
        hint={dict.club.anchorHelp}
        error={fieldError("anchorUnit")}
      >
        <NativeSelect id="anchorUnit" name="anchorUnit" defaultValue={initial.anchorUnit}>
          {units.map((unit) => (
            <NativeSelectOption key={unit} value={unit}>
              {dict.units[unit].name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        id="editWindowMinutes"
        label={dict.club.editWindow}
        error={fieldError("editWindowMinutes")}
      >
        <Input
          id="editWindowMinutes"
          name="editWindowMinutes"
          type="number"
          inputMode="numeric"
          min={0}
          max={120}
          required
          defaultValue={initial.editWindowMinutes}
        />
      </FormField>
      <FormField id="booksAddedBy" label={dict.club.booksAddedBy} hint={dict.club.booksAddedByHelp}>
        <NativeSelect id="booksAddedBy" name="booksAddedBy" defaultValue={initial.booksAddedBy}>
          {bookAdders.map((who) => (
            <NativeSelectOption key={who} value={who}>
              {dict.club.bookAdders[who]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="timeZone" label={dict.club.timeZone} hint={dict.club.timeZoneHelp} error={fieldError("timeZone")}>
        <NativeSelect id="timeZone" name="timeZone" defaultValue={initial.timeZone}>
          {timeZones.map((zone) => (
            <NativeSelectOption key={zone} value={zone}>
              {zone.replaceAll("_", " ")}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      {message && (
        <p className={`text-sm ${state.ok ? "text-muted-foreground" : "text-destructive"}`}>{message}</p>
      )}
      <Button type="submit" disabled={pending}>
        {dict.common.save}
      </Button>
    </form>
  );
}
