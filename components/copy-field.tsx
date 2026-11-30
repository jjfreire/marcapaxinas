"use client";

import { type ReactNode, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// A read-only text field (a link) with a "Copy" button after it, and room
// for more buttons (`children`). The text stays selectable by hand.
export function CopyField({
  value,
  label,
  copy,
  copied,
  children,
}: {
  value: string;
  label: string;
  copy: string;
  copied: string;
  children?: ReactNode;
}) {
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // navigator.clipboard only exists in secure contexts (HTTPS or localhost),
  // so a self-hosted club reached over plain HTTP on its LAN falls back to
  // execCommand, and failing that leaves the text selected to copy by hand.
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      return;
    } catch {}
    input.current?.focus();
    input.current?.select();
    if (document.execCommand("copy")) setDone(true);
  };

  return (
    <div className="flex flex-col gap-2">
      <Input ref={input} readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onCopy}>
          {done ? copied : copy}
        </Button>
        {children}
      </div>
    </div>
  );
}
