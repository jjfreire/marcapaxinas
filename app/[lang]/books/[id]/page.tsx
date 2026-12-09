import { Suspense } from "react";

import { PageSkeleton, StampText } from "@/components/blocks";
import { AheadMarker, NewMark, positionLabel } from "@/components/discussion";
import { fmt } from "@/i18n/config";
import { plural } from "@/lib/format";
import { bookPage } from "@/lib/book-page";
import { IndexRow } from "@/components/book/nav";
import { renderNow } from "@/lib/data";
import { countAhead, listNotePositions } from "@/lib/discussion";
import { newNotesByPosition } from "@/lib/news";
import { countReflections } from "@/lib/reflections";

import { NoteComposer } from "./notes/parts";
import { Rating } from "./rating/parts";
import { revealDue } from "@/lib/rating-reveal";
import { ratingState } from "@/lib/rating-state";
import { Reflections, reflectionsAhead } from "./reflections/parts";
import { atEnd } from "@/lib/spoilers";

export default function NotesPage({ params }: PageProps<"/[lang]/books/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Notes params={params} />
    </Suspense>
  );
}

// The notes tab is an index: one row per position with visible notes,
// from where the viewer is backwards, each opening its own page.
async function Notes({ params }: Pick<PageProps<"/[lang]/books/[id]">, "params">) {
  const { id } = await params;
  return bookPage(id, "notes", async (ctx) => {
    const { book, progress, dict, locale } = ctx;
    const [positions, ahead, news, reflections, rating] = await Promise.all([
      listNotePositions(book.id, progress),
      countAhead(book.id, progress),
      newNotesByPosition(book.id, ctx.member.id, progress, ctx.since),
      reflectionsAhead(ctx),
      // A deadline that passed is acted on before showing it, so the
      // reveal never waits for the morning job.
      renderNow().then(async (now) => {
        await revealDue(now, [book.id]);
        return ratingState(book.id, ctx.member.id, ctx.club.timeZone, now);
      }),
    ]);
    // The reflections block shows (and the notes get their own heading
    // under it) for someone at the end who reads the book, or when there
    // are reflections to read. Under the rating block, too.
    const withReflections = atEnd(progress, book.length) && (ctx.isReader || (await countReflections(book.id)) > 0);

    return (
      <>
        {/* The club's rating (club readings only). */}
        {rating && <Rating ctx={ctx} state={rating} />}
        <Reflections ctx={ctx} />
        {/* One marker for everything ahead: the notes past my progress,
            and the final reflections waiting at the end. */}
        {(ahead.notes > 0 || reflections > 0) && (
          <AheadMarker heading={dict.notes.aheadHeading}>
            {[
              ahead.notes > 0 && plural({ one: dict.notes.aheadOne, other: dict.notes.aheadOther }, ahead.notes),
              reflections > 0 &&
                plural({ one: dict.reflections.aheadOne, other: dict.reflections.aheadOther }, reflections),
            ]
              .filter(Boolean)
              .join(" ")}
          </AheadMarker>
        )}
        {(withReflections || rating) && (
          <h2 className="border-b border-foreground pb-1.5 font-serif text-lg font-bold">{dict.notes.index}</h2>
        )}
        {positions.length === 0 ? (
          <p className="text-muted-foreground">{dict.notes.empty}</p>
        ) : (
          <nav aria-label={dict.notes.index}>
            <ul className="flex flex-col gap-2">
              {positions.map((p) => {
                const label = positionLabel(dict, book.anchorUnit, p.position);
                return (
                  <li key={p.position}>
                    <IndexRow
                      href={`/${locale}/books/${book.id}/notes/${p.position}`}
                      title={
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-bold tracking-wider uppercase">
                            {/* Your own position is stamped, as on the card. */}
                            {!ctx.peeking && p.position === progress ? <StampText>{label}</StampText> : label}
                          </span>
                          {news.has(p.position) && <NewMark dict={dict} />}
                        </span>
                      }
                      // Commas, like the byline ("4 notas, 2 respuestas").
                      detail={[
                        p.notes === 1 ? dict.notes.countOne : fmt(dict.notes.countOther, { count: p.notes }),
                        p.replies > 0 &&
                          (p.replies === 1 ? dict.notes.repliesOne : fmt(dict.notes.repliesOther, { count: p.replies })),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    />
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
        {ctx.isReader && <NoteComposer ctx={ctx} />}
      </>
    );
  });
}
