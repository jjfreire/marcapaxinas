"use client";

import { type ReactNode, useId, useState } from "react";

// The book page's "Has leído hasta el CAP. 9  Cambiar" line: the button sits next to
// the stamp it changes, and the progress control (children, rendered on the
// server) opens below the line.
export function ProgressToggle({
  line,
  label,
  className,
  buttonClassName,
  children,
}: {
  line: ReactNode;
  label: string;
  className: string;
  buttonClassName: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <p className={className}>
        {line}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className={buttonClassName}
        >
          {label}
        </button>
      </p>
      <div id={id} hidden={!open} className="mt-1 mb-2">
        {children}
      </div>
    </>
  );
}
