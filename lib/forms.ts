import { z } from "zod";

// Every row is keyed by a UUID: ids from forms, bound arguments and
// route params are checked with this.
export const idSchema = z.uuid();

// What a form's Server Action returns to `useActionState`. Errors are keys
// into `dict.common` (or the form's own section), translated by the form.
// `E` lists the errors an action can return, so the form that shows them
// must have a message for each (ComposeForm's `messages`): a misspelt or
// new key fails to compile instead of falling back to a wrong message.
export type FormState<E extends string> = {
  ok?: boolean;
  // Changes on every success, so a form can tell two successes apart.
  nonce?: number;
  error?: E;
  fields?: Record<string, "required" | "tooLong" | "invalid">;
  // Where to go after a success, to show what was just written (a new
  // note on its position's page, a new character's page). Without it the
  // form stays where it is and refreshes.
  href?: string;
};

export function fieldErrors(error: z.ZodError): FormState<"invalidForm"> {
  const fields: NonNullable<FormState<"invalidForm">["fields"]> = {};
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

// A form's fields through its schema, or null: for actions that return
// nothing to show (a forged or stale form just does nothing). The ones
// that answer a form use `safeParse(formValues(…))` and `fieldErrors`.
export function parseForm<S extends z.ZodType>(schema: S, formData: FormData): z.infer<S> | null {
  const parsed = schema.safeParse(formValues(formData));
  return parsed.success ? parsed.data : null;
}

// A month ("YYYY-MM") and a wall time ("YYYY-MM-DDTHH:mm", the club's),
// as the forms post them: a book's month and meetup, a vote's deadlines.
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const wallTimeSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

// FormData -> plain object, with empty strings as undefined so optional
// fields validate as missing.
export function formValues(formData: FormData): Record<string, string | undefined> {
  const values: Record<string, string | undefined> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") values[key] = value.trim() === "" ? undefined : value.trim();
  }
  return values;
}
