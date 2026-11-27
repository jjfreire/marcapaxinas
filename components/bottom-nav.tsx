"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { Locale } from "@/i18n/config";

type Labels = { home: string; books: string; club: string; me: string; main: string };

// The four sections, fixed at the bottom where the thumb is (DESIGN.md:
// mono uppercase labels, the current one in stamp red with a top bar).
export function BottomNav({ locale, labels }: { locale: Locale; labels: Labels }) {
  const pathname = usePathname();
  const base = `/${locale}`;
  const items = [
    { href: base, label: labels.home, current: pathname === base },
    // A book's pages belong to Books (they're reached from its shelf too).
    { href: `${base}/books`, label: labels.books, current: pathname.startsWith(`${base}/books`) },
    // Votes are opened from Club, so their pages belong to it.
    {
      href: `${base}/club`,
      label: labels.club,
      current: pathname.startsWith(`${base}/club`) || pathname.startsWith(`${base}/votes`),
    },
    { href: `${base}/me`, label: labels.me, current: pathname.startsWith(`${base}/me`) },
  ];
  return (
    <nav
      aria-label={labels.main}
      className="fixed inset-x-0 bottom-0 z-10 border-t-2 border-foreground bg-card pb-[env(safe-area-inset-bottom,0px)]"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className="-mt-0.5 grid min-h-14 place-items-center border-t-[3px] border-transparent text-sm font-bold tracking-wide uppercase aria-[current=page]:border-stamp aria-[current=page]:text-stamp"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
