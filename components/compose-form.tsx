"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  startTransition,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";
import { messageFor } from "@/i18n/config";

// A form for writing something (note, reply, character, take, quote).
// Fields are rendered on the server and passed as children. The text is
// only cleared after a success: React would otherwise reset the form after
// any action, losing what was typed when, say, a name is a duplicate.
export function ComposeForm<E extends string>({
  id,
  action,
  hidden,
  submitLabel,
  submitFor,
  messages,
  children,
}: {
  // For fields that live elsewhere on the page and join with `form=`
  // (a vote's stamps, on each book's card).
  id?: string;
  action: (state: FormState<E>, formData: FormData) => Promise<FormState<E>>;
  hidden: Record<string, string>;
  // Left out when a child renders its own submit button (a vote's
  // stamps: only while there's something to save), reading `pending`
  // from useComposePending().
  submitLabel?: string;
  // The button's name for screen readers, when the label alone is vague
  // because the form repeats down a list ("Elegir este libro" under each
  // tied book → "Elegir este libro: «…» para enero de
  // 2027"); start it with the label, so voice control finds it..
  submitFor?: string;
  // Error key -> translated message, one for every error the action can
  // return; `invalidForm` is also the fallback.
  messages: Record<E | "invalidForm", string>;
  children: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState<FormState<E>, FormData>(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const close = useContext(CloseReveal);

  // The success this form already acted on. Next keeps a page you left
  // mounted but hidden (React Activity) and runs its effects again when it
  // shows, so without this, going back to the list after adding a
  // character would open the character again.
  const handled = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!state.ok || handled.current === state.nonce) return;
    handled.current = state.nonce;
    formRef.current?.reset();
    // Inside a ComposeReveal, the form folds away again after posting.
    close?.();
    // Showing what was written somewhere else (`href`): the action returns
    // where instead of calling redirect(), because a redirect to the same
    // page (a new note at the chapter you're on) wouldn't reset or fold
    // this form, and it would skip the steps above.
    if (state.href) {
      router.push(state.href);
      return;
    }
    // The action calls refresh() too, but on some routes (characters)
    // the client didn't apply the refreshed tree; refreshing from here
    // always works.
    router.refresh();
  }, [state.nonce, state.ok, state.href, router, close]);

  return (
    <form
      id={id}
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
      <Pending value={pending}>{children}</Pending>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {messageFor(state.error, messages)}
        </p>
      )}
      {submitLabel !== undefined && (
        // Wraps instead of running out of the column on a phone.
        <Button
          type="submit"
          disabled={pending}
          aria-label={submitFor}
          className="h-auto min-h-11 self-start py-2 whitespace-normal"
        >
          {submitLabel}
        </Button>
      )}
    </form>
  );
}

const CloseReveal = createContext<(() => void) | null>(null);

// Whether the form is being sent, for a submit button of its own.
const Pending = createContext(false);
export const useComposePending = () => useContext(Pending);

// A composer folded behind one button at the end of a list ("Escribir una
// nota"), out of the way until asked for. A disclosure: the button says
// whether it's open and which region it controls; opening moves the focus
// to the first field, and posting closes it again (the ComposeForm inside
// calls back) with the focus back on the button. The form is only hidden,
// never unmounted, so closing it keeps what was typed.
export function ComposeReveal({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const focusField = useRef(false);

  useEffect(() => {
    if (!open || !focusField.current) return;
    focusField.current = false;
    const region = regionRef.current;
    if (!region) return;
    // Bring the form up from behind the bottom navigation first (the
    // page's scroll-padding keeps it below the sticky book bar), then
    // focus without a second jump.
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The wrapper (button + form), so the button stays in view above it.
    (region.parentElement ?? region).scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    region
      .querySelector<HTMLElement>("textarea, input:not([type=hidden]), select")
      ?.focus({ preventScroll: true });
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        aria-expanded={open}
        aria-controls={regionId}
        className="self-start"
        onClick={() => {
          focusField.current = !open;
          setOpen(!open);
        }}
      >
        {label}
      </Button>
      <div id={regionId} ref={regionRef} hidden={!open}>
        <CloseReveal value={close}>{children}</CloseReveal>
      </div>
    </div>
  );
}
