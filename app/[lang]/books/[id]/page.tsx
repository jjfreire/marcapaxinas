import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton, StampText } from "@/components/blocks";
import { Ahead, positionLabel } from "@/components/discussion";
import { buttonVariants } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import { bookPage } from "@/lib/book-page";
import { countAhead, listNotePositions } from "@/lib/discussion";

import { NoteComposer } from "./notes/parts";

export default function NotesPage({ params }: PageProps<"/[lang]/books/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Notes params={params} />
    </Suspense>
  );
}

// The notes tab is an index: one ruled line per position with visible
// notes, from where the viewer is backwards, each opening its own page.
async function Notes({ params }: Pick<PageProps<"/[lang]/books/[id]">, "params">) {
  const { id } = await params;
  return bookPage(id, "notes", async (ctx) => {
    const { book, progress, dict, locale } = ctx;
    const [positions, ahead] = await Promise.all([
      listNotePositions(book.id, progress),
      countAhead(book.id, progress),
    ]);

    return (
      <>
        {ctx.isReader && (
          // The composer is at the end, past every row: a way down to it.
          <a href="#note-body" className={buttonVariants({ variant: "outline", className: "self-start" })}>
            {dict.notes.write}
          </a>
        )}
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
            <ul className="flex flex-col">
              {positions.map((p) => {
                const label = positionLabel(dict, book.anchorUnit, p.position);
                return (
                  <li key={p.position} className="border-b border-rule">
                    <Link
                      href={`/${locale}/books/${book.id}/notes/${p.position}`}
                      className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 hover:bg-muted/50"
                    >
                      <span className="font-mono text-sm font-bold tracking-widest uppercase">
                        {/* Your own position is stamped, as on the card. */}
                        {!ctx.peeking && p.position === progress ? <StampText>{label}</StampText> : label}
                      </span>
                      {/* Commas, like the byline ("4 notas, 2 respuestas"). */}
                      <span className="font-mono text-sm text-muted-foreground">
                        {[
                          p.notes === 1 ? dict.notes.countOne : fmt(dict.notes.countOther, { count: p.notes }),
                          p.replies > 0 &&
                            (p.replies === 1 ? dict.notes.repliesOne : fmt(dict.notes.repliesOther, { count: p.replies })),
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </Link>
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
