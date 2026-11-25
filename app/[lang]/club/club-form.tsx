"use client";

import { useActionState } from "react";

import { buttonClass, Field, inputClass } from "@/components/ui";
import type { Dictionary } from "@/i18n/dictionaries/es";
import type { FormState } from "@/lib/forms";
import type { AnchorUnit } from "@/lib/format";

import { saveClub } from "./actions";

const units: AnchorUnit[] = ["chapter", "page", "percent"];

export function ClubForm({
  dict,
  initial,
}: {
  dict: Pick<Dictionary, "club" | "common" | "units">;
  initial: { name: string; anchorUnit: AnchorUnit; editWindowMinutes: number };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveClub, {});
  const fieldError = (name: string) => {
    const key = state.fields?.[name];
    return key ? dict.common[key] : undefined;
  };
  const message = state.ok
    ? dict.common.saved
    : state.error === "forbidden"
      ? dict.common.forbidden
      : state.error && dict.common.invalidForm;

  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label={dict.club.name} error={fieldError("name")}>
        <input name="name" required maxLength={60} defaultValue={initial.name} className={inputClass} />
      </Field>
      <Field label={dict.club.anchorUnit} hint={dict.club.anchorHelp} error={fieldError("anchorUnit")}>
        <select name="anchorUnit" defaultValue={initial.anchorUnit} className={inputClass}>
          {units.map((unit) => (
            <option key={unit} value={unit}>
              {dict.units[unit].name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={dict.club.editWindow} error={fieldError("editWindowMinutes")}>
        <input
          name="editWindowMinutes"
          type="number"
          min={0}
          max={120}
          required
          defaultValue={initial.editWindowMinutes}
          className={inputClass}
        />
      </Field>
      {message && <p className={`text-sm ${state.ok ? "text-muted" : "text-accent"}`}>{message}</p>}
      <button type="submit" disabled={pending} className={buttonClass}>
        {dict.common.save}
      </button>
    </form>
  );
}
