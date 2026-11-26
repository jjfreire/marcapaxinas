"use client";

// Progress timeline (DESIGN.md): an ink line with a tick per chapter (or
// every 5, 10... on long books) and one seal per reader at their position.
// Positions are progress, not content, so every reader of the book shows.

import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import { useId, useState } from "react";

import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { type AnchorUnit, formatPosition } from "@/lib/format";

export type TimelineReader = { id: string; name: string; avatar?: string | null; position: number };

const SEAL = 30; // px
const LANE = 32; // px between stacked rows of seals
// Seals whose centres are closer than this (as a share of the line) go to
// another row. Neighbours may overlap by 6px (DESIGN.md), so centres need
// 24px: 11% of the line on a 320px phone (a ~218px line). On wider screens
// the rows are just a little more generous than needed.
const MIN_GAP = 11;
// At most this many rows; readers beyond what fits at a crowded position
// collapse into a "+N" seal on the top available row, so a crowded chapter
// keeps the card short while an inline list reveals everyone on demand.
const MAX_LANES = 3;

export function Timeline({
  unit,
  length,
  readers,
  me,
  dict,
  ariaLabel,
  showDetails = false,
}: {
  unit: AnchorUnit;
  length: number;
  readers: TimelineReader[];
  me: string;
  dict: Dictionary;
  ariaLabel?: string;
  showDetails?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  const step = tickStep(length);
  const ticks: number[] = [];
  for (let k = step === 1 ? 1 : step; k < length; k += step) ticks.push(k);
  ticks.push(length);

  const seals = placeSeals(readers, length, me);
  const lanes = Math.max(1, ...seals.map((s) => s.lane + 1));
  const lineY = (lanes - 1) * LANE + SEAL / 2;
  const canExpand = showDetails && readers.length > 1;
  const groups = canExpand && open ? groupReaders(readers, length, me) : [];

  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <div
        role="img"
        aria-label={ariaLabel ?? label(dict, unit, length, readers, me)}
        onClick={canExpand ? () => setOpen((v) => !v) : undefined}
        className={cn("flex flex-col gap-1.5", canExpand && "cursor-pointer")}
      >
        <div className="relative mx-[15px]" style={{ height: lineY + SEAL / 2 }} aria-hidden>
          <div className="absolute inset-x-0 h-[1.5px] bg-foreground" style={{ top: lineY }} />
          {ticks.map((k) => (
            <div
              key={k}
              className="absolute h-2 w-px -translate-x-1/2 bg-foreground opacity-45"
              style={{ left: `${(k / length) * 100}%`, top: lineY - 3 }}
            />
          ))}
          {seals.map((s) => {
            const isMore = s.kind === "more";
            const isWideMore = isMore && s.more >= 10;
            return (
              <span
                key={s.reader.id}
                className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[1.5px] text-xs font-bold uppercase tabular-nums ${sealColours(isMore ? s.moreKind : s.kind)}`}
                style={{
                  left: `${s.x}%`,
                  top: lineY - s.lane * LANE,
                  minWidth: SEAL,
                  width: isWideMore ? "auto" : SEAL,
                  height: SEAL,
                  paddingInline: isWideMore ? 7 : 0,
                  zIndex: s.kind === "mine" ? 2 : 1,
                }}
              >
                {s.kind === "mine"
                  ? dict.home.youSeal
                  : s.kind === "more"
                    ? fmt(dict.home.moreSeal, { count: s.more })
                    : initial(s.reader.name)}
              </span>
            );
          })}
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

      {canExpand && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-muted-foreground underline decoration-rule underline-offset-4 hover:text-foreground"
          >
            <span>{open ? dict.home.readersHide : fmt(dict.home.readersShow, { count: readers.length })}</span>
            <ChevronDownIcon
              className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")}
              aria-hidden
            />
          </button>

          {open && (
            <ul id={listId} className="border-t border-rule text-sm">
              {groups.map((g) => (
                <li key={g.position} className="flex flex-col gap-1 border-b border-rule py-2 last:border-b-0">
                  <span className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                    {positionText(dict, unit, length, g.position)}
                    {g.readers.length > 1 ? ` (${g.readers.length})` : ""}
                  </span>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {g.readers.map((r) => {
                      const isMe = r.id === me;
                      return (
                        <span key={r.id} className={cn("inline-flex items-center gap-1", isMe && "font-bold text-stamp")}>
                          <span aria-hidden>{r.avatar ?? "🙂"}</span>
                          <span>{isMe ? fmt(dict.home.timelineMe, { name: r.name }) : r.name}</span>
                        </span>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

type Kind = "mine" | "finished" | "notStarted" | "reading" | "more";
type SealKind = Exclude<Kind, "more">;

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

type Seal = { reader: TimelineReader; x: number; lane: number; kind: Kind; moreKind: SealKind; more: number };

function clampPos(position: number, length: number) {
  return Math.max(0, Math.min(position, length));
}

function readerKind(position: number, length: number): SealKind {
  return position >= length ? "finished" : position === 0 ? "notStarted" : "reading";
}

// Mine goes first on row 0. Remaining readers are grouped by exact position
// so a crowded chapter collapses within its own position instead of swallowing
// an adjacent chapter into "+N". When a crowded chapter has another occupied
// position close ahead, it leaves one lane open for the neighbour when possible.
function placeSeals(readers: TimelineReader[], length: number, me: string): Seal[] {
  const lanes: Seal[][] = [];
  const xFor = (pos: number) => (pos / length) * 100;
  const clashes = (lane: Seal[], x: number) => lane.filter((s) => Math.abs(s.x - x) < MIN_GAP);

  const meReader = readers.find((r) => r.id === me);
  const mePos = meReader ? clampPos(meReader.position, length) : null;
  if (meReader && mePos !== null) {
    (lanes[0] ??= []).push({ reader: meReader, x: xFor(mePos), lane: 0, kind: "mine", moreKind: "mine", more: 0 });
  }

  const byPos = new Map<number, TimelineReader[]>();
  const others = readers
    .filter((r) => r.id !== me)
    .sort((a, b) => clampPos(a.position, length) - clampPos(b.position, length) || a.name.localeCompare(b.name));
  for (const r of others) {
    const pos = clampPos(r.position, length);
    const list = byPos.get(pos) ?? [];
    list.push(r);
    byPos.set(pos, list);
  }

  const positions = Array.from(byPos.keys()).sort((a, b) => a - b);
  for (let i = 0; i < positions.length; i++) {
    const pos = positions[i];
    const group = byPos.get(pos)!;
    const x = xFor(pos);
    const kind = readerKind(pos, length);
    const free: number[] = [];
    for (let l = 0; l < MAX_LANES; l++) {
      if (!lanes[l] || clashes(lanes[l], x).length === 0) free.push(l);
    }

    if (free.length === 0) {
      // Every row near `x` is already occupied by distinct positions: fold
      // into the nearest top-row seal as a last resort.
      const top = clashes(lanes[MAX_LANES - 1], x);
      const seal = top.find((s) => s.kind === "more") ?? top[0];
      seal.more = seal.kind === "more" ? seal.more + group.length : group.length + 1;
      seal.kind = "more";
      seal.moreKind = "reading";
      continue;
    }

    // Reserve the top free lane when another occupied position sits close
    // ahead, so a crowded chapter doesn't starve its neighbour.
    const hasAheadNeighbour = positions.slice(i + 1).some((nextPos) => xFor(nextPos) - x < MIN_GAP);
    const available = hasAheadNeighbour && free.length >= 2 ? free.slice(0, -1) : free;

    if (group.length <= available.length) {
      for (let j = 0; j < group.length; j++) {
        (lanes[available[j]] ??= []).push({
          reader: group[j],
          x,
          lane: available[j],
          kind,
          moreKind: kind,
          more: 0,
        });
      }
      continue;
    }

    // When a position overflows what fits individually, keep only one seal
    // on the base row (`me` if present at this position, else the first
    // reader) and stack a single "+N" right above it.
    if (mePos !== pos && available.length >= 2) {
      (lanes[available[0]] ??= []).push({
        reader: group[0],
        x,
        lane: available[0],
        kind,
        moreKind: kind,
        more: 0,
      });
      (lanes[available[1]] ??= []).push({
        reader: group[1],
        x,
        lane: available[1],
        kind: "more",
        moreKind: kind,
        more: group.length - 1,
      });
      continue;
    }

    (lanes[available[0]] ??= []).push({
      reader: group[0],
      x,
      lane: available[0],
      kind: "more",
      moreKind: kind,
      more: group.length,
    });
  }

  return lanes.flat();
}

function groupReaders(readers: TimelineReader[], length: number, me: string) {
  const byPos = new Map<number, TimelineReader[]>();
  for (const r of readers) {
    const pos = clampPos(r.position, length);
    const list = byPos.get(pos) ?? [];
    list.push(r);
    byPos.set(pos, list);
  }
  return Array.from(byPos.entries())
    .sort(([a], [b]) => b - a)
    .map(([position, list]) => ({
      position,
      readers: list.sort((a, b) => Number(b.id === me) - Number(a.id === me) || a.name.localeCompare(b.name)),
    }));
}

function positionText(dict: Dictionary, unit: AnchorUnit, length: number, position: number) {
  return position === 0
    ? dict.home.notStarted
    : position >= length
      ? dict.home.finished
      : formatPosition(dict, unit, position);
}

function initial(name: string) {
  return Array.from(name.trim())[0] ?? "?";
}

function label(dict: Dictionary, unit: AnchorUnit, length: number, readers: TimelineReader[], me: string) {
  const list = readers
    .map((r) =>
      fmt(dict.home.timelineReader, {
        name: r.id === me ? fmt(dict.home.timelineMe, { name: r.name }) : r.name,
        position: positionText(dict, unit, length, r.position),
      }),
    )
    .join("; ");
  return fmt(dict.home.timelineLabel, { list });
}
