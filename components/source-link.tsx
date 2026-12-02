import { cn } from "cn";

import type { Dictionary } from "@/i18n/dictionaries/es";
import { SOURCE_URL } from "@/lib/source";

// A calm, external link to the repository (lib/source.ts). A plain <a>:
// it leaves the app, so no Next <Link> prefetching.
export function SourceLink({ copy, className }: { copy: Dictionary["source"]; className?: string }) {
  return (
    <a
      href={SOURCE_URL}
      rel="noopener"
      className={cn(
        "inline-flex min-h-11 items-center self-start rounded-sm text-sm text-muted-foreground underline decoration-rule underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      {copy.link}
    </a>
  );
}
