"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";

import { cn } from "cn";

import { FormField } from "@/components/blocks";
import { confirmBoxClass, confirmButtonClass } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { messageFor } from "@/i18n/config";
import type { DeleteError, EditError } from "@/lib/discussion-actions";
import type { FormState } from "@/lib/forms";

export type AuthorControlsCopy = {
  edit: string; // "Editar (7 min)" when there is time left
  editLabel: string;
  editHint: string;
  editWindow: string; // "Te quedan 7 min para editar."
  save: string;
  delete: string;
  confirmDelete: string;
  // What deleting does: the particular hint (a note stays as "deleted"),
  // else the general warning.
  deleteHint?: string;
  deleteWarning: string;
  cancel: string;
  errors: Record<EditError | DeleteError, string>;
};

// Edit (while the window lasts) and delete, for the author. Both report
// errors (e.g. the window closed while typing) and keep what was typed, and
// their buttons are disabled while the action runs.
export function AuthorControls({
  id,
  text,
  max,
  canEdit,
  editAction,
  deleteAction,
  copy,
}: {
  id: string;
  text: string;
  max: number;
  canEdit: boolean;
  editAction: (state: FormState<EditError>, formData: FormData) => Promise<FormState<EditError>>;
  deleteAction: (state: FormState<DeleteError>, formData: FormData) => Promise<FormState<DeleteError>>;
  copy: AuthorControlsCopy;
}) {
  const [mode, setMode] = useState<"edit" | "delete" | null>(null);
  const [editState, edit, editing] = useActionState<FormState<EditError>, FormData>(editAction, {});
  const [deleteState, remove, deleting] = useActionState<FormState<DeleteError>, FormData>(deleteAction, {});
  const router = useRouter();

  useEffect(() => {
    if (editState.ok || deleteState.ok) router.refresh();
  }, [editState.nonce, deleteState.nonce, editState.ok, deleteState.ok, router]);

  const submit = (dispatch: (data: FormData) => void) => (event: React.FormEvent<HTMLFormElement>) => {
    // Handled by hand so a failed save doesn't reset what was typed.
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => dispatch(data));
  };
  const toggle = (next: "edit" | "delete") => setMode((current) => (current === next ? null : next));
  const errorText = (state: FormState<EditError | DeleteError>) => messageFor(state.error, copy.errors) ?? null;

  return (
    <div className="flex flex-col gap-2">
      <div className="-ml-3 flex gap-1">
        {canEdit && (
          <Button
            type="button"
            variant="ghost"
            aria-expanded={mode === "edit"}
            onClick={() => toggle("edit")}
            className="text-muted-foreground"
          >
            {copy.edit}
          </Button>
        )}
        {/* Red text, not a red button: it sits under every note you wrote. */}
        <Button
          type="button"
          variant="ghost"
          aria-expanded={mode === "delete"}
          onClick={() => toggle("delete")}
          className="text-destructive hover:text-destructive"
        >
          {copy.delete}
        </Button>
      </div>

      {mode === "edit" && (
        <form onSubmit={submit(edit)} className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{copy.editWindow}</p>
          <FormField id={`edit-${id}`} label={copy.editLabel} hint={copy.editHint}>
            <Textarea id={`edit-${id}`} name="text" required maxLength={max} defaultValue={text} />
          </FormField>
          {errorText(editState) && (
            <p role="alert" className="text-sm text-destructive">
              {errorText(editState)}
            </p>
          )}
          <Button type="submit" disabled={editing} className="self-start">
            {copy.save}
          </Button>
        </form>
      )}

      {/* The same box as every two-step action (components/confirm.tsx). */}
      {mode === "delete" && (
        <form
          onSubmit={submit(remove)}
          className={cn(
            confirmBoxClass("danger"),
            "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-150",
          )}
        >
          <p className="break-words">{copy.deleteHint ?? copy.deleteWarning}</p>
          {errorText(deleteState) && (
            <p role="alert" className="text-sm text-destructive">
              {errorText(deleteState)}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              disabled={deleting}
              className={confirmButtonClass("danger")}
            >
              {copy.confirmDelete}
            </Button>
            <Button type="button" variant="ghost" className="text-muted-foreground" onClick={() => setMode(null)}>
              {copy.cancel}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
