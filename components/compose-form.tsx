"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, startTransition, useActionState, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";

// A form for writing something (note, reply, character, take, quote).
// Fields are rendered on the server and passed as children. The text is
// only cleared after a success: React would otherwise reset the form after
// any action, losing what was typed when, say, a name is a duplicate.
export function ComposeForm({
  action,
  hidden,
  submitLabel,
  messages,
  children,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  hidden: Record<string, string>;
  submitLabel: string;
  // Error key -> translated message; `invalidForm` is the fallback.
  messages: Record<string, string> & { invalidForm: string };
  children: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    // The action calls refresh() too, but on some routes (characters)
    // the client didn't apply the refreshed tree; refreshing from here
    // always works.
    router.refresh();
  }, [state.nonce, state.ok, router]);

  return (
    <form
      ref={formRef}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {messages[state.error] ?? messages.invalidForm}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}
