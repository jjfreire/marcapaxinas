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

// A cloth's edge: ink by day; at night its own text colour, faint, so
// dark cloths still stand apart from the night ground.
export const clothEdge = "border-foreground dark:border-current/35";

// The book's cloth over the title of its shelf card and of its page's
// header: a small swatch (48 by 8px) of the spine, with the spine's edge
// so even "papel" shows, like the colour tab on an index card.
// Decorative: the title under it names the book.
export function ClothStrip({ cloth, className }: { cloth: Cloth; className?: string }) {
  return (
    <div
      aria-hidden
      data-cloth={cloth}
      className={cn("h-2 w-12 shrink-0 rounded-[2px] border", clothEdge, clothClass[cloth], className)}
    />
  );
}
