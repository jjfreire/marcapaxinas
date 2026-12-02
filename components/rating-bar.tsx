import { cn } from "cn";

// A rating as ten boxes (decided 2026-12-02, replacing the thermometer):
// the first round(score) are filled, so 7.5 fills 8 and 7.4 fills 7
// (halves round up, as `Math.round`). On a book's card, in the list and
// in the rating block it is an image named by `label` ("Nota del club:
// 7,8 de 10") with the number after it. On a shelf spine it is only the
// bar, inside the spine's library sticker: the spine's own name carries
// the score, so there it is decoration.

export function filledBoxes(score: number) {
  return Math.min(10, Math.max(0, Math.round(score)));
}

export function RatingBar({
  score,
  label,
  text,
  className,
}: {
  score: number;
  label: string;
  // The number as shown ("7,8"), after the bar.
  text: string;
  className?: string;
}) {
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center gap-2", className)}>
      <Boxes score={score} className="grid-cols-[repeat(10,10px)] gap-0.5" box="h-2.5 border-[1.5px]" />
      <span aria-hidden className="font-bold tabular-nums">
        {text}
      </span>
    </span>
  );
}

// The bar alone, for a spine's library sticker: a track as wide as the
// spine, 9px tall, with a 1px border in the spine's text colour; filled
// boxes solid, empty ones holes onto the spine's own ground, 1px apart.
// Read at a glance as how far the track is filled.
export function SpineRatingBar({ score }: { score: number }) {
  return (
    <Boxes
      score={score}
      data-rating-sticker
      className="w-full grid-cols-10 gap-px rounded-[2px] border border-current p-px"
      box="h-[5px] rounded-none"
    />
  );
}

function Boxes({
  score,
  className,
  box,
  ...rest
}: { score: number; className?: string; box: string; "data-rating-sticker"?: boolean }) {
  const on = filledBoxes(score);
  return (
    <span aria-hidden data-filled={on} className={cn("grid", className)} {...rest}>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} data-on={i < on} className={cn("rounded-[1px] border-current data-[on=true]:bg-current", box)} />
      ))}
    </span>
  );
}
