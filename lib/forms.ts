import type { z } from "zod";

// What a form's Server Action returns to `useActionState`. Errors are keys
// into `dict.common` (or the form's own section), translated by the form.
export type FormState = {
  ok?: boolean;
  // Changes on every success, so a form can tell two successes apart.
  nonce?: number;
  error?: string;
  fields?: Record<string, "required" | "tooLong" | "invalid">;
  // Where to go after a success, to show what was just written (a new
  // note on its position's page, a new character's page). Without it the
  // form stays where it is and refreshes.
  href?: string;
};

export function fieldErrors(error: z.ZodError): FormState {
  const fields: NonNullable<FormState["fields"]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (fields[key]) continue;
    fields[key] =
      issue.code === "too_big"
        ? "tooLong"
        : issue.code === "too_small" && issue.origin === "string"
          ? "required"
          : "invalid";
  }
  return { error: "invalidForm", fields };
}

// FormData -> plain object, with empty strings as undefined so optional
// fields validate as missing.
export function formValues(formData: FormData): Record<string, string | undefined> {
  const values: Record<string, string | undefined> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") values[key] = value.trim() === "" ? undefined : value.trim();
  }
  return values;
}
