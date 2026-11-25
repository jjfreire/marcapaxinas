import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

const DATE_TYPES = new Set(["date", "datetime-local", "month", "time", "week"])

// iOS Safari gives date and time inputs an intrinsic min width that
// overflows a narrow card, and centres their value. As a block, with no
// native appearance (iOS only: elsewhere it can drop the picker button),
// they fit their container and read left-aligned like the other fields.
const DATE_INPUT =
  "block text-left [@supports(-webkit-touch-callout:none)]:appearance-none [&::-webkit-date-and-time-value]:min-h-[1.5em] [&::-webkit-date-and-time-value]:text-left"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        type && DATE_TYPES.has(type) && DATE_INPUT,
        "h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
