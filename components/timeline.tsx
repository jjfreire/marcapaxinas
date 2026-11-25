// Progress timeline (DESIGN.md): an ink line with a tick per chapter (or
// every 5, 10... on long books) and one seal per reader at their position.
// Positions are progress, not content, so every reader of the book shows.

import type React from "react";

import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { type AnchorUnit, formatPosition } from "@/lib/format";

export type TimelineReader = { id: string; name: string; position: number };

const SEAL = 30; // px
const LANE = 32; // px between stacked rows of seals
// Seals closer than this (as a share of the line) go to another row. A
// seal is about 9% of the line on a 340px phone; on wider screens the rows
// are just a little more generous than needed.
const MIN_GAP = 9;

export function Timeline({
  unit,
  length,
  readers,
  me,
  dict,
}: {
  unit: AnchorUnit;
  length: number;
  readers: TimelineReader[];
  me: string;
  dict: Dictionary;
}) {
  const step = tickStep(length);
  const ticks: number[] = [];
  for (let k = step === 1 ? 1 : step; k < length; k += step) ticks.push(k);
  ticks.push(length);

  const seals = placeSeals(readers, length, me);
  const lanes = Math.max(1, ...seals.map((s) => s.lane + 1));
  const lineY = (lanes - 1) * LANE + SEAL / 2;

  return (
    <div role="img" aria-label={label(dict, unit, length, readers, me)} className="flex flex-col gap-1.5 pt-1">
      <div className="relative mx-[15px]" style={{ height: lineY + SEAL / 2 }} aria-hidden>
        <div className="absolute inset-x-0 h-[1.5px] bg-foreground" style={{ top: lineY }} />
        {ticks.map((k) => (
          <div
            key={k}
            className="absolute h-2 w-px -translate-x-1/2 bg-foreground opacity-45"
            style={{ left: `${(k / length) * 100}%`, top: lineY - 3 }}
          />
        ))}
        {seals.map((s) => (
          <span
            key={s.reader.id}
            className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[1.5px] font-mono text-xs font-bold uppercase motion-safe:rotate-(--tilt) ${sealColours(s.kind)}`}
            style={
              {
                left: `${s.x}%`,
                top: lineY - s.lane * LANE,
                width: SEAL,
                height: SEAL,
                zIndex: s.kind === "mine" ? 2 : 1,
                "--tilt": `${tilt(s.reader.id)}deg`,
              } as React.CSSProperties
            }
          >
            {s.kind === "mine" ? dict.home.youSeal : initial(s.reader.name)}
          </span>
        ))}
      </div>
      <div className="flex justify-between font-mono text-sm text-muted-foreground" aria-hidden>
        <span>{formatPosition(dict, unit, 1)}</span>
        <span>{formatPosition(dict, unit, length)}</span>
      </div>
    </div>
  );
}

type Kind = "mine" | "finished" | "notStarted" | "reading";

function sealColours(kind: Kind) {
  switch (kind) {
    case "mine":
      return "border-stamp bg-stamp text-stamp-foreground";
    case "finished":
      return "border-stamp bg-card text-stamp";
    case "notStarted":
      return "border-muted-foreground bg-card text-muted-foreground";
    default:
      return "border-foreground bg-card text-foreground";
  }
}

// One tick per position on short books; every 5, 10, 25... on long ones,
// so there are never more than about 30.
function tickStep(length: number) {
  for (const step of [1, 5, 10, 25, 50, 100, 250, 500, 1000]) if (length / step <= 30) return step;
  return Math.ceil(length / 30);
}

// Readers from the start of the line onwards, each in the lowest row where
// it doesn't cover the previous seal, so nobody hides anybody. At the same
// position, mine goes first (lowest, on the line).
function placeSeals(readers: TimelineReader[], length: number, me: string) {
  const sorted = [...readers].sort(
    (a, b) => a.position - b.position || Number(b.id === me) - Number(a.id === me) || a.name.localeCompare(b.name),
  );
  const lastX: number[] = [];
  return sorted.map((reader) => {
    const x = (Math.min(reader.position, length) / length) * 100;
    let lane = lastX.findIndex((prev) => x - prev >= MIN_GAP);
    if (lane === -1) lane = lastX.length;
    lastX[lane] = x;
    const kind: Kind =
      reader.id === me ? "mine" : reader.position >= length ? "finished" : reader.position === 0 ? "notStarted" : "reading";
    return { reader, x, lane, kind };
  });
}

// Between -8 and 6 degrees, the same for a member every time.
function tilt(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 15) - 8;
}

function initial(name: string) {
  return Array.from(name.trim())[0] ?? "?";
}

function label(dict: Dictionary, unit: AnchorUnit, length: number, readers: TimelineReader[], me: string) {
  const list = readers
    .map((r) =>
      fmt(dict.home.timelineReader, {
        name: r.id === me ? fmt(dict.home.timelineMe, { name: r.name }) : r.name,
        position:
          r.position === 0
            ? dict.home.notStarted
            : r.position >= length
              ? dict.home.finished
              : formatPosition(dict, unit, r.position),
      }),
    )
    .join("; ");
  return fmt(dict.home.timelineLabel, { list });
}
