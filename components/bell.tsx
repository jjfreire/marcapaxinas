"use client";

import { BellIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { markAllRead } from "@/app/[lang]/notifications/actions";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";

export type BellItem = { id: string; text: string; href: string; date: string; unread: boolean };

// The bell at the top right (M5, decided 2026-11-27): the notifications
// sent to me, also without push. A stamp dot while something is unread;
// opening it marks all as read. The panel drops in under the header with
// a short scale-and-fade (Base UI via coss ui), off with reduced motion.
export function Bell({
  items,
  unread,
  labels,
}: {
  items: BellItem[];
  unread: boolean;
  labels: { bell: string; bellUnread: string; title: string; empty: string };
}) {
  const [hasUnread, setHasUnread] = useState(unread);
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next && hasUnread) {
          setHasUnread(false);
          void markAllRead();
        }
      }}
    >
      <PopoverTrigger
        aria-label={hasUnread ? labels.bellUnread : labels.bell}
        className="relative grid size-11 shrink-0 place-items-center rounded-full text-foreground hover:bg-muted active:bg-muted"
      >
        <BellIcon className="size-6" aria-hidden />
        {hasUnread && (
          <span aria-hidden className="absolute top-2 right-2.5 size-2.5 rounded-full border-2 border-background bg-stamp" />
        )}
      </PopoverTrigger>
      <PopoverPopup
        align="end"
        sideOffset={8}
        className="w-[min(24rem,calc(100vw-2rem))] rounded-md border-[1.5px] border-foreground bg-card shadow-none before:hidden data-starting-style:-translate-y-1 motion-reduce:transition-none"
      >
        <PopoverTitle className="border-b border-foreground pb-1.5 font-serif text-lg font-bold">{labels.title}</PopoverTitle>
        {items.length === 0 ? (
          <p className="pt-3 text-muted-foreground">{labels.empty}</p>
        ) : (
          <ul className="max-h-[60dvh] overflow-y-auto">
            {items.map((item) => (
              <li key={item.id} className="border-b border-rule last:border-b-0">
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 flex-col justify-center gap-0.5 py-2.5 hover:bg-muted active:bg-muted"
                >
                  <span className={item.unread ? "font-bold" : undefined}>{item.text}</span>
                  <span className="text-sm text-muted-foreground">{item.date}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverPopup>
    </Popover>
  );
}
