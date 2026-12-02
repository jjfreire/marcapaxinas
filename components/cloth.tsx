import { cn } from "cn";

import type { cloths } from "@/db/schema";

export type Cloth = (typeof cloths)[number];

// A book's binding cloth (DESIGN.md, "Binding cloth"): its ground and the
// text on it. Written out whole so Tailwind finds every class.
export const clothClass: Record<Cloth, string> = {
  granate: "bg-cloth-granate text-cloth-granate-foreground",
  botella: "bg-cloth-botella text-cloth-botella-foreground",
  marino: "bg-cloth-marino text-cloth-marino-foreground",
  tabaco: "bg-cloth-tabaco text-cloth-tabaco-foreground",
  pizarra: "bg-cloth-pizarra text-cloth-pizarra-foreground",
  ocre: "bg-cloth-ocre text-cloth-ocre-foreground",
  papel: "bg-cloth-papel text-cloth-papel-foreground",
};

// A cloth's edge: ink by day; at night its own text colour at half
// strength, so dark cloths (and "papel") stand apart from the night ground.
export const clothEdge = "border-foreground dark:border-current/50";

// A piece of the book's cloth, with the spine's edge so even "papel"
// shows: a small tab (48 by 8px) over the title of its shelf card, a thin
// edge (6px) beside the title and author of its page's header, like a
// spine's. Sized by the caller. Decorative: the title names the book.
export function ClothStrip({ cloth, className }: { cloth: Cloth; className?: string }) {
  return (
    <div
      aria-hidden
      data-cloth={cloth}
      className={cn("shrink-0 rounded-[2px] border", clothEdge, clothClass[cloth], className)}
    />
  );
}
