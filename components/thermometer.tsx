import { cn } from "cn";

// A rating as a thermometer (decided 2026-11-27): a bar filled to the
// score out of 10, with the number. Horizontal on a book's card; vertical
// and without the number on a shelf spine. `label` is the whole reading
// for screen readers ("Nota del club: 7,8 de 10").
export function Thermometer({
  score,
  label,
  text,
  vertical = false,
  className,
}: {
  score: number;
  label: string;
  // The number as shown ("7,8"); none on a spine.
  text?: string;
  vertical?: boolean;
  className?: string;
}) {
  const fill = `${Math.min(100, Math.max(0, score * 10))}%`;
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center gap-2", vertical && "flex-col-reverse", className)}>
      <span
        aria-hidden
        className={cn(
          "relative overflow-hidden rounded-sm border-[1.5px] border-foreground bg-card",
          vertical ? "h-16 w-2" : "h-2.5 w-24",
        )}
      >
        <span
          className={cn("absolute bg-foreground", vertical ? "inset-x-0 bottom-0" : "inset-y-0 left-0")}
          style={vertical ? { height: fill } : { width: fill }}
        />
      </span>
      {text && (
        <span aria-hidden className="font-bold tabular-nums">
          {text}
        </span>
      )}
    </span>
  );
}
