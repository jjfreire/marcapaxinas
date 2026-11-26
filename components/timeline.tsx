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
// Seals whose centres are closer than this (as a share of the line) go to
// another row. Neighbours may overlap by 6px (DESIGN.md), so centres need
// 24px: 11% of the line on a 320px phone (a ~218px line). On wider screens
// the rows are just a little more generous than needed.
const MIN_GAP = 11;
// At most this many rows; a reader who fits in none of them is counted in
// a "+N" seal on the top row, so a crowded chapter keeps the card short.
const MAX_LANES = 3;

export function Timeline({
  unit,
  length,
  readers,
  me,
  dict,
  ariaLabel,
}: {
  unit: AnchorUnit;
  length: number;
  readers: TimelineReader[];
  me: string;
  dict: Dictionary;
  ariaLabel?: string;
}) {
  const step = tickStep(length);
  const ticks: number[] = [];
  for (let k = step === 1 ? 1 : step; k < length; k += step) ticks.push(k);
  ticks.push(length);

  const seals = placeSeals(readers, length, me);
  const lanes = Math.max(1, ...seals.map((s) => s.lane + 1));
  const lineY = (lanes - 1) * LANE + SEAL / 2;

  return (
    <div role="img" aria-label={ariaLabel ?? label(dict, unit, length, readers, me)} className="flex flex-col gap-1.5 pt-1">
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
            className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[1.5px] text-xs font-bold uppercase motion-safe:rotate-(--tilt) ${sealColours(s.kind)}`}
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
            {s.kind === "mine"
              ? dict.home.youSeal
              : s.kind === "more"
                ? fmt(dict.home.moreSeal, { count: s.more })
                : initial(s.reader.name)}
          </span>
        ))}
      </div>
      {/* Under the first and last ticks: the line's start means "not
          started", and position 1 sits at 1/length. */}
      <div className="relative mx-[15px] h-5 text-sm text-muted-foreground" aria-hidden>
        {length > 1 && (
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${100 / length}%` }}>
            {formatPosition(dict, unit, 1)}
          </span>
        )}
        {/* Centred on the end, but never more than the 15px margin past it. */}
        <span className="absolute right-0 whitespace-nowrap" style={{ transform: "translateX(min(50%, 15px))" }}>
          {formatPosition(dict, unit, length)}
        </span>
      </div>
    </div>
  );
}

type Kind = "mine" | "finished" | "notStarted" | "reading" | "more";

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

type Seal = { reader: TimelineReader; x: number; lane: number; kind: Kind; more: number };

// Mine first, always on the line; then everyone else from the start of the
// line onwards, each in the lowest row where it covers no other seal by
// more than 6px. When all MAX_LANES rows are taken there, the seal it
// clashes with on the top row becomes (or grows) a "+N" seal.
function placeSeals(readers: TimelineReader[], length: number, me: string): Seal[] {
  const sorted = [...readers].sort(
    (a, b) => Number(b.id === me) - Number(a.id === me) || a.position - b.position || a.name.localeCompare(b.name),
  );
  const lanes: Seal[][] = [];
  for (const reader of sorted) {
    const x = (Math.min(reader.position, length) / length) * 100;
    const clashes = (lane: Seal[]) => lane.filter((s) => Math.abs(s.x - x) < MIN_GAP);
    let lane = 0;
    while (lane < lanes.length && clashes(lanes[lane]).length > 0) lane++;
    if (lane < MAX_LANES) {
      const kind: Kind =
        reader.id === me ? "mine" : reader.position >= length ? "finished" : reader.position === 0 ? "notStarted" : "reading";
      (lanes[lane] ??= []).push({ reader, x, lane, kind, more: 0 });
      continue;
    }
    // Mine is always on row 0, so the top row never holds it.
    const top = clashes(lanes[MAX_LANES - 1]);
    const seal = top.find((s) => s.kind === "more") ?? top[0];
    seal.more = seal.kind === "more" ? seal.more + 1 : 2;
    seal.kind = "more";
  }
  return lanes.flat();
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
