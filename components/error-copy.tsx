"use client";

import { createContext, type ReactNode, use } from "react";

import type { Dictionary } from "@/i18n/dictionaries/es";

// The error page's words. `app/[lang]/error.tsx` must be a Client
// Component and can't read the dictionary, so the `[lang]` layout, which
// it sits under, hands them down.
type ErrorCopy = Dictionary["errorPage"];

const Context = createContext<ErrorCopy | null>(null);

export function ErrorCopyProvider({ copy, children }: { copy: ErrorCopy; children: ReactNode }) {
  return <Context value={copy}>{children}</Context>;
}

export function useErrorCopy(): ErrorCopy {
  const copy = use(Context);
  if (!copy) throw new Error("useErrorCopy outside ErrorCopyProvider");
  return copy;
}
