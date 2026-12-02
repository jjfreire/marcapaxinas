// The months to come on the club's shelf (decided 2026-12-02): pure
// helpers, shared by the Books page (which months) and the bookshelf
// (how they fit), and tested on their own in tests/e2e/shelf-cloth.spec.ts.

// The months of `year` still to come, newest first like the spines, as
// "YYYY-MM": from `month` (this month) to December, without the months that
// have a book on the shelf, and without this month when it has a book at
// all (it's in the list above the shelf already). None for another year.
export function monthsToCome(year: string, month: string, shelved: Set<string>, thisMonthHasBook: boolean): string[] {
  if (year !== month.slice(0, 4)) return [];
  const out: string[] = [];
  for (let m = 12; m >= Number(month.slice(5, 7)); m--) {
    const key = `${year}-${String(m).padStart(2, "0")}`;
    if (shelved.has(key) || (key === month && thisMonthHasBook)) continue;
    out.push(key);
  }
  return out;
}

export const GHOST_WIDE = 44;
export const GHOST_THIN = 24;
const GAP = 4;

// How the empty places stand in a row `width` wide, before a first spine
// `firstSpine` wide (`width` null: a phone's sideways row). They never
// make a row of their own: on a phone, or when they don't fit beside the
// first book at the thinnest spine's width, they're thin outlines; if even
// thin ones don't fit, only those nearest the books (the soonest months)
// stand. Returns how many to keep (the last ones) and whether thin.
export function ghostLayout(count: number, firstSpine: number, width: number | null): { keep: number; thin: boolean } {
  if (count === 0) return { keep: 0, thin: true };
  if (width === null) return { keep: count, thin: true };
  if (count * (GHOST_WIDE + GAP) + firstSpine <= width) return { keep: count, thin: false };
  const fit = Math.max(0, Math.floor((width - firstSpine) / (GHOST_THIN + GAP)));
  return { keep: Math.min(count, fit), thin: true };
}
