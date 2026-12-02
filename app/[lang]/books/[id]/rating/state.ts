import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { books, members, progress, ratings } from "@/db/schema";
import { CLUB_MIN_READERS, clubRaters, clubReadersOf, ratingDeadline } from "@/lib/club-reading";
import { wallToInstant } from "@/lib/zoned";

export type Db = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

// Who gave which score: shown once the rating is revealed (decided
// 2026-11-27, like a vote's stamps), never before.
export type RatingRow = { id: string; name: string; avatar: string | null; score: number; mine: boolean };

// Where a book's rating stands for one member (M6, decided 2026-11-27).
// Before the reveal only the member's own score leaves this function (no
// one else's, no average); after it, who rated what too.
export type RatingState = {
  bookId: string;
  revealed: boolean;
  // Club raters (still reading, still in the club) and how many of them
  // have rated: what the reveal waits for.
  raters: number;
  rated: number;
  // Club ratings stored, whoever gave them (an admin can reveal once
  // there is one).
  clubRatings: number;
  mine: { score: number; later: boolean } | null;
  // Only readers who finished it rate: blind with the club before the
  // reveal, as a later reading after it.
  canRate: "club" | "later" | null;
  // Why someone who reads it (or read it) can't rate now.
  note: "finishToRate" | "laterReader" | "leftBook" | "rateLater" | null;
  // After the reveal: the club's scores and the later readings', by name.
  club: RatingRow[];
  later: RatingRow[];
  // Before the reveal: when it reveals by itself (decided 2026-12-02),
  // the day the club reads, and whether that has passed (then the first
  // club score reveals it). A date, never anything about the scores.
  deadline: { day: string; meetup: boolean; passed: boolean } | null;
  // After the reveal, for admins: whether "hide them again" applies.
  canHide: boolean;
};

// The first instant of `month` ("YYYY-MM") in `zone`.
function monthStartsAt(month: string, zone: string): Date {
  return wallToInstant(`${month}-01T00:00`, zone) ?? new Date(`${month}-01T00:00:00Z`);
}

// Null when there is no rating block: a book not revealed yet that isn't
// a club reading (fewer than 2 readers joined by the end of its month),
// or whose month hasn't started. A revealed book keeps its club rating
// even if a reader leaves later. `conn` is a transaction in the actions,
// which re-check all of it there.
export async function ratingState(
  bookId: string,
  memberId: string,
  zone: string,
  now: Date,
  conn: Db = db,
): Promise<RatingState | null> {
  const [book] = await conn
    .select({
      id: books.id,
      month: books.month,
      length: books.length,
      meetingAt: books.meetingAt,
      revealedAt: books.ratingsRevealedAt,
      revealCause: books.ratingsRevealCause,
    })
    .from(books)
    .where(eq(books.id, bookId));
  if (!book) return null;
  const revealed = book.revealedAt !== null;
  if (!revealed) {
    if (now < monthStartsAt(book.month, zone)) return null;
    const readers = (await clubReadersOf([book], zone, conn)).get(book.id) ?? [];
    if (readers.length < CLUB_MIN_READERS) return null;
  }
  // One after another: `conn` may be a transaction.
  const raters = await clubRaters(book, zone, conn);
  const rows = await conn
    .select({
      memberId: ratings.memberId,
      score: ratings.score,
      later: ratings.later,
      name: members.name,
      avatar: members.avatar,
    })
    .from(ratings)
    .innerJoin(members, eq(members.id, ratings.memberId))
    .where(eq(ratings.bookId, book.id))
    .orderBy(asc(members.name));
  const [reading] = await conn
    .select({ position: progress.position, leftAt: progress.leftAt })
    .from(progress)
    .where(and(eq(progress.bookId, book.id), eq(progress.memberId, memberId)));

  const clubRows = rows.filter((r) => !r.later);
  const clubIds = new Set(clubRows.map((r) => r.memberId));
  const own = rows.find((r) => r.memberId === memberId);
  const isReader = !!reading && reading.leftAt === null;
  const finished = isReader && reading.position >= book.length;
  const isRater = raters.includes(memberId);

  let canRate: RatingState["canRate"] = null;
  let note: RatingState["note"] = null;
  if (!revealed) {
    if (own) {
      // Yours stands; changeable only while you're a club rater.
      if (isRater && finished) canRate = "club";
    } else if (isRater) {
      if (finished) canRate = "club";
      else note = "finishToRate";
    } else if (isReader) note = "laterReader";
    else if (reading) note = "leftBook";
  } else if (!(own && !own.later)) {
    // After the reveal the club's scores are fixed; whoever reads it and
    // finished it rates as a later reading (a club rater who never did
    // too).
    if (finished) {
      canRate = "later";
      if (!own) note = "rateLater";
    } else if (isReader && !own) note = "finishToRate";
  }

  const deadline = ratingDeadline(book, zone);
  const due = revealed ? null : deadline;
  // Hiding it again only makes sense when it would stay blind: a club
  // rater still hasn't rated at all, and the deadline is ahead.
  const anyRated = new Set(rows.map((r) => r.memberId));
  const canHide =
    revealed &&
    book.revealCause !== "all" &&
    deadline.at > now &&
    raters.some((id) => !anyRated.has(id));
  const shown = (r: (typeof rows)[number]): RatingRow => ({
    id: r.memberId,
    name: r.name,
    avatar: r.avatar,
    score: r.score,
    mine: r.memberId === memberId,
  });
  return {
    bookId: book.id,
    revealed,
    raters: raters.length,
    rated: raters.filter((id) => clubIds.has(id)).length,
    clubRatings: clubRows.length,
    mine: own ? { score: own.score, later: own.later } : null,
    canRate,
    note,
    club: revealed ? clubRows.map(shown) : [],
    later: revealed ? rows.filter((r) => r.later).map(shown) : [],
    deadline: due && { day: due.day, meetup: due.meetup, passed: due.at <= now },
    canHide,
  };
}
