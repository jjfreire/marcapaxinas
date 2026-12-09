"use client";

import { useState } from "react";

import { FormField } from "@/components/blocks";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { fmt } from "@/i18n/config";

// Merging a character into another (an admin's two-step action): the
// target's select and the warning that names both, which follows the
// choice. Before one is picked (or before the script loads) it says "the
// one you pick".
export function MergeTarget({
  from,
  options,
  copy,
}: {
  from: string;
  options: { id: string; name: string }[];
  copy: { label: string; hint: string; placeholder: string; warning: string; warningPick: string };
}) {
  const [to, setTo] = useState("");
  const target = options.find((o) => o.id === to)?.name;
  return (
    <>
      <FormField id="merge-target" label={copy.label} hint={copy.hint}>
        <NativeSelect
          id="merge-target"
          name="targetId"
          required
          defaultValue=""
          onChange={(e) => setTo(e.currentTarget.value)}
        >
          <NativeSelectOption value="" disabled>
            {copy.placeholder}
          </NativeSelectOption>
          {options.map((o) => (
            <NativeSelectOption key={o.id} value={o.id}>
              {o.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <p className="break-words" aria-live="polite">
        {target ? fmt(copy.warning, { from, to: target }) : fmt(copy.warningPick, { from })}
      </p>
    </>
  );
}
