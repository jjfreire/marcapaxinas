// Progress timeline (DESIGN.md). A Server Component: it picks the strings
// the drawing needs and builds the accessible label here, so the client
// part (timeline-view.tsx) receives those strings and not the dictionary.

import { TimelineView, type TimelineCopy, type TimelineReader } from "@/components/timeline-view";
import { fmt } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/es";
import { type AnchorUnit, positionText } from "@/lib/format";

export type { TimelineReader };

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
  const home = dict.home;
  const copy: TimelineCopy = {
    position: dict.units[unit].short,
    upTo: dict.units[unit].upTo,
    notStarted: home.notStarted,
    finished: home.finished,
    youSeal: home.youSeal,
    moreSeal: home.moreSeal,
    timelineMe: home.timelineMe,
    readersShow: home.readersShow,
    readersHide: home.readersHide,
  };
  return (
    <TimelineView
      length={length}
      readers={readers}
      me={me}
      copy={copy}
      ariaLabel={ariaLabel ?? label(dict, unit, copy, length, readers, me)}
      showDetails={showDetails}
    />
  );
}

// "Lectores: Uxía, leído hasta el cap. 4; Brais (tú), Sin empezar".
function label(
  dict: Dictionary,
  unit: AnchorUnit,
  copy: TimelineCopy,
  length: number,
  readers: TimelineReader[],
  me: string,
) {
  const readTo = { ...copy, position: dict.units[unit].readTo };
  const list = readers
    .map((r) =>
      fmt(dict.home.timelineReader, {
        name: r.id === me ? fmt(dict.home.timelineMe, { name: r.name }) : r.name,
        position: positionText(readTo, length, r.position),
      }),
    )
    .join("; ");
  return fmt(dict.home.timelineLabel, { list });
}
