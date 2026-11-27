"use client";

import { XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState, useSyncExternalStore, useTransition } from "react";

import type { UnlockNotice as Notice } from "@/lib/unlock";

// The unlock notice (PLAN.md, "Unlocking while reading", 2026-11-27):
// after saving progress forward, a short card at the bottom says what it
// made visible and links to it. The text comes from the server (counts
// only). One host in the root layout shows it, so it survives the card
// that saved it leaving the page (a book finished on home).

type Shown = { notice: Notice; key: number; pathname: string };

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

// Long enough to read it and reach the link; it waits while hovered or
// focused.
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
  return (
    <form
      className={className}
      action={(formData) =>
        startTransition(async () => {
          const notice = await action(formData);
          // A new save replaces (or clears) the previous notice.
          set(notice && { notice, key: Date.now(), pathname: window.location.pathname });
          router.refresh();
        })
      }
    >
      {children}
    </form>
  );
}

// Rendered once, in the root layout (inside <Suspense>: usePathname).
// The status region is always there, so screen readers announce the
// notice when it fills in.
export function UnlockNoticeHost() {
  const current = useSyncExternalStore(
    subscribe,
    () => shown,
    () => null,
  );
  const pathname = usePathname();
  const visible = current && current.pathname === pathname ? current : null;

  // Leaving the page (the link, or anywhere else) takes it away.
  useEffect(() => {
    if (current && current.pathname !== pathname) set(null);
  }, [current, pathname]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 z-20 bottom-[calc(env(safe-area-inset-bottom,0px)+4.25rem)]"
    >
      {visible && <Card key={visible.key} notice={visible.notice} />}
    </div>
  );
}

function Card({ notice }: { notice: Notice }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => set(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [paused]);

  return (
    <div className="mx-auto max-w-xl px-4">
      <div
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
        }}
        className="pointer-events-auto flex items-start gap-2 rounded-md border-[1.5px] border-foreground bg-card py-2 pr-1 pl-4 text-card-foreground animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
      >
        <div className="flex min-w-0 flex-1 flex-col items-start pt-2.5">
          <p>{notice.text}</p>
          <Link
            href={notice.href}
            className="inline-flex min-h-11 items-center gap-1.5 font-bold underline decoration-1 underline-offset-4"
          >
            {notice.link}
            <span aria-hidden>→</span>
          </Link>
        </div>
        <button
          type="button"
          aria-label={notice.close}
          onClick={() => set(null)}
          className="grid size-11 shrink-0 place-items-center rounded-sm hover:bg-muted active:bg-muted"
        >
          <XIcon aria-hidden className="size-5" />
        </button>
      </div>
    </div>
  );
}
