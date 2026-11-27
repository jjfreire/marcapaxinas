"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useTransition } from "react";

// A form for a Server Action that returns nothing, which also calls
// router.refresh() once it's done: on a book's pages the server's
// refresh() alone has left the client showing the old tree (see
// CLAUDE.md, ComposeForm and ReadingButton). The fields are children, so
// they stay server-rendered.
export function RefreshForm({
  action,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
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
          await action(formData);
          router.refresh();
        })
      }
    >
      {children}
    </form>
  );
}
