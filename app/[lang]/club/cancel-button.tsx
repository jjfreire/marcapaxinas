"use client";

import { Button } from "@/components/ui/button";

// "Cancel" inside a confirmation built on <details>: closes it, so the
// step back is as easy to find as the step forward.
export function CancelButton({ label }: { label: string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="text-muted-foreground"
      onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
    >
      {label}
    </Button>
  );
}
