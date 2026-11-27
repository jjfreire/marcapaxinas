"use client";

import { XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";

import type { UnlockNotice as Notice } from "@/lib/unlock";

// The unlock notice (PLAN.md, "Unlocking while reading", 2026-11-27):
// after saving progress forward, a short card at the bottom says what it
// made visible and links to it. The text comes from the server (counts
// only). The host sits at the end of the app shell's <main> (the next tab
// stops after the page's content), so it outlives the form that saved
// (a book finished on home leaves the page).

type Shown = {
  notice: Notice;
  key: number;
  pathname: string;
  // The form that saved, to keep it clear of the card.
  form: HTMLFormElement;
  // Saved from the keyboard: the card then stays until closed (WCAG
  // 2.2.1), as reaching it takes a few tab stops.
  keyboard: boolean;
};

let shown: Shown | null = null;
const listeners = new Set<() => void>();
function set(next: Shown | null) {
  shown = next;
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// Long enough to read it and reach the link.
const SHOW_MS = 8000;

// A form for setProgress: shows the notice it returns, and calls
// router.refresh() after it like RefreshForm (see CLAUDE.md). The fields
// are children, so they stay server-rendered.
export function UnlockForm({
  action,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<Notice | null>;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  // How the last save was started: a key press (Enter, Space on the
  // button) or a pointer.
  const keyboard = useRef(false);
  return (
    <form
      ref={ref}
      className={className}
      onKeyDown={() => (keyboard.current = true)}
      onPointerDown={() => (keyboard.current = false)}
      action={(formData) =>
        startTransition(async () => {
          const notice = await action(formData);
          // A new save replaces (or clears) the previous notice.
          set(
            notice && ref.current
              ? { notice, key: Date.now(), pathname: window.location.pathname, form: ref.current, keyboard: keyboard.current }
              : null,
          );
          router.refresh();
        })
      }
    >
      {children}
    </form>
  );
}

// In the app shell, at the end of <main>. The sentence's live region is
// always there (screen readers announce it when it fills in) and holds
// only the sentence: the link and the close button stay out of it.
export function UnlockNoticeHost() {
  const current = useSyncExternalStore(
    subscribe,
    () => shown,
    () => null,
  );
  const pathname = usePathname();
  const visible = current && current.pathname === pathname ? current : null;
  const textId = useId();

  // Leaving the page (the link, or anywhere else) takes it away.
  useEffect(() => {
    if (current && current.pathname !== pathname) set(null);
  }, [current, pathname]);

  return (
    // `data-unlock` makes <main> reserve room for the card (Shell).
    <div data-unlock={visible ? "" : undefined}>
      <p id={textId} role="status" className="sr-only">
        {visible?.notice.text}
      </p>
      {visible && <Card key={visible.key} shown={visible} textId={textId} />}
    </div>
  );
}

function Card({ shown: { notice, form, keyboard }, textId }: { shown: Shown; textId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // Used from the keyboard (saved with it, or a key pressed in the card):
  // no timer at all. Otherwise it waits while hovered or focused, and
  // starts its 8 s again after.
  const [sticky, setSticky] = useState(keyboard);

  useEffect(() => {
    if (sticky || hovered || focused) return;
    const timer = setTimeout(() => set(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [sticky, hovered, focused]);

  // Never over the form that saved (and what it changed next to it):
  // scroll it up above the card, into the room <main> now reserves.
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card || !form.isConnected) return;
    const overlap = form.getBoundingClientRect().bottom + 8 - card.getBoundingClientRect().top;
    if (overlap > 0) window.scrollBy({ top: overlap, behavior: "instant" });
  }, [form]);

  return (
    <div className="pointer-events-none fixed inset-x-0 z-20 bottom-[calc(env(safe-area-inset-bottom,0px)+4rem)]">
      <div className="mx-auto max-w-xl px-4">
        <div
          ref={ref}
          data-unlock-card
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
          }}
          onKeyDown={() => setSticky(true)}
          className="pointer-events-auto flex flex-col rounded-md border-[1.5px] border-foreground bg-card pt-2 pr-1 pl-4 text-card-foreground animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
        >
          {/* The status region above already says it to screen readers. */}
          <p aria-hidden className="pr-3">
            {notice.text}
          </p>
          <div className="flex items-center justify-between gap-2">
            <Link
              href={notice.href}
              aria-describedby={textId}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-bold underline decoration-1 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {notice.link}
              <span aria-hidden>→</span>
            </Link>
            <button
              type="button"
              aria-label={notice.close}
              onClick={() => set(null)}
              className="grid size-11 shrink-0 place-items-center rounded-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring active:bg-muted"
            >
              <XIcon aria-hidden className="size-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
