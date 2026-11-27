import { Suspense } from "react";

import { PageSkeleton, StampText } from "@/components/blocks";
import { Ahead, NewMark, positionLabel } from "@/components/discussion";
import { fmt } from "@/i18n/config";
import { bookPage, IndexRow } from "@/lib/book-page";
import { countAhead, listNotePositions } from "@/lib/discussion";
import { newNotesByPosition } from "@/lib/news";

import { NoteComposer } from "./notes/parts";
import { Reflections } from "./reflections/parts";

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
    const [positions, ahead, news] = await Promise.all([
      listNotePositions(book.id, progress),
      countAhead(book.id, progress),
      newNotesByPosition(book.id, ctx.member.id, progress, ctx.since),
    ]);

    return (
      <>
        <Reflections ctx={ctx} />
        <Ahead
          count={ahead.notes}
          one={dict.notes.aheadOne}
          other={dict.notes.aheadOther}
          heading={dict.notes.aheadHeading}
        />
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
