import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { PageSkeleton } from "@/components/blocks";
import { AheadMarker, positionLabel } from "@/components/discussion";
import { buttonVariants } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import { bookPage } from "@/lib/book-page";
import { Crumb, Neighbours } from "@/components/book/nav";
import { renderNow } from "@/lib/data";
import { listThreadsAt, neighbourPositions, threadRank } from "@/lib/discussion";
import { idSchema } from "@/lib/forms";

import { FocusHash } from "../focus-hash";
import { NoteComposer, ThreadItem } from "../parts";

type Props = PageProps<"/[lang]/books/[id]/notes/[position]">;

// Threads load 20 at a time; "show more" asks for the next 20 with `?n=`.
const PAGE = 20;
const MAX = 2000;

const noteParam = idSchema;

const positionParam = z
  .string()
  .regex(/^\d{1,6}$/)
  .transform(Number);

// `?n=` rounded up to a whole number of pages, between one page and MAX.
function shownCount(raw: string | string[] | undefined) {
  const n = Number(typeof raw === "string" ? raw : PAGE);
  if (!Number.isInteger(n) || n < PAGE) return PAGE;
  return Math.min(Math.ceil(n / PAGE) * PAGE, MAX);
}

export default function NotesAtPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NotesAt params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function NotesAt({ params, searchParams }: Props) {
  const [{ id, position: raw }, query] = await Promise.all([params, searchParams]);
  return bookPage(id, "notes", async (ctx) => {
    const { book, progress, dict, locale } = ctx;
    const parsed = positionParam.safeParse(raw);
    // Only the book's own length decides "not found": it's public, so a
    // hidden position and an empty one look alike.
    if (!parsed.success || parsed.data > book.length) notFound();
    const position = parsed.data;
    const base = `/${locale}/books/${book.id}`;
    const label = positionLabel(dict, book.anchorUnit, position);

    // "NOTAS › CAP. 5": where this page sits, the way up to the index.
    const heading = <Crumb parent={{ href: base, label: dict.bookPage.tabs.notes }} current={label} dict={dict} />;
    // Past the viewer's progress nothing is read: the page is the same
    // whether or not anything is anchored here.
    if (position > progress) {
      return (
        <>
          {heading}
          <AheadMarker heading={dict.notes.aheadHeading}>{dict.notes.notThereYet}</AheadMarker>
        </>
      );
    }

    // `?note=<id>` (after posting one, or from a reply notification):
    // load enough pages to show that thread, and focus it. Only a thread
    // the viewer sees at this position counts; any other id changes
    // nothing, so the link can't tell what's hidden.
    const target = noteParam.safeParse(query.note);
    const rank = target.success ? await threadRank(book.id, position, progress, target.data) : null;
    const limit = Math.max(shownCount(query.n), rank === null ? 0 : shownCount(String(rank)));
    const [{ threads, total }, around, now] = await Promise.all([
      listThreadsAt(book.id, position, progress, limit),
      neighbourPositions(book.id, position, progress),
      renderNow(),
    ]);

    // Previous and next positions with visible notes, under the heading
    // and again at the end.
    const at = (p: number | null) =>
      p === null ? null : { href: `${base}/notes/${p}`, label: positionLabel(dict, book.anchorUnit, p) };
    const neighbours = (className: string) => (
      <Neighbours
        label={dict.notes.around}
        previous={at(around.previous)}
        next={at(around.next)}
        dict={dict}
        className={className}
      />
    );

    return (
      <>
        <FocusHash key={`${limit}-${rank === null ? "" : target.data}`} note={rank === null ? undefined : target.data} posted={dict.notes.posted} />
        {heading}
        {neighbours("-mt-3 border-b pb-2")}
        {threads.length === 0 ? (
          <p className="text-muted-foreground">{dict.notes.emptyHere}</p>
        ) : (
          <div className="rounded-sm border border-border bg-card px-4">
            {threads.map((thread, i) => (
              <ThreadItem key={thread.id} thread={thread} ctx={ctx} now={now} anchor={`t${i + 1}`} />
            ))}
          </div>
        )}
        {total > PAGE && (
          <div className="flex flex-col items-start gap-2">
            {/* A status, so "show more" is announced: "40 de 45 notas". */}
            <p role="status" className="text-sm text-muted-foreground">
              {fmt(dict.notes.showing, { shown: threads.length, total })}
            </p>
            {total > threads.length && (
              <Link
                href={`${base}/notes/${position}?n=${limit + PAGE}#t${limit + 1}`}
                className={buttonVariants({ variant: "outline" })}
              >
                {dict.notes.showMore}
              </Link>
            )}
          </div>
        )}
        {neighbours("border-t pt-2")}
        {ctx.isReader && <NoteComposer ctx={ctx} position={position} />}
      </>
    );
  }, { level: "item" });
}
