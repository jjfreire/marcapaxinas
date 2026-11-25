import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { PageSkeleton } from "@/components/blocks";
import { AheadMarker, positionLabel } from "@/components/discussion";
import { buttonVariants } from "@/components/ui/button";
import { fmt } from "@/i18n/config";
import { bookPage } from "@/lib/book-page";
import { listThreadsAt, neighbourPositions, renderNow } from "@/lib/discussion";

import { FocusHash } from "../focus-hash";
import { NoteComposer, ThreadItem } from "../parts";

type Props = PageProps<"/[lang]/books/[id]/notes/[position]">;

// Threads load 20 at a time; "show more" asks for the next 20 with `?n=`.
const PAGE = 20;
const MAX = 2000;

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

    const heading = (
      <h2 className="flex items-center gap-3 font-mono text-sm font-bold tracking-widest uppercase">
        {label}
        <span className="h-px flex-1 bg-rule" aria-hidden />
      </h2>
    );
    const back = (
      <Link href={base} className="-mt-2 inline-flex h-11 items-center self-start font-mono text-sm">
        ← {dict.notes.back}
      </Link>
    );

    // Past the viewer's progress nothing is read: the page is the same
    // whether or not anything is anchored here.
    if (position > progress) {
      return (
        <>
          {back}
          {heading}
          <AheadMarker heading={dict.notes.aheadHeading}>{dict.notes.notThereYet}</AheadMarker>
        </>
      );
    }

    const limit = shownCount(query.n);
    const [{ threads, total }, around, now] = await Promise.all([
      listThreadsAt(book.id, position, progress, limit),
      neighbourPositions(book.id, position, progress),
      renderNow(),
    ]);

    // Previous and next positions with visible notes, under the heading
    // and again at the end.
    const neighbours = (edge: string) =>
      (around.previous !== null || around.next !== null) && (
        <nav
          aria-label={dict.notes.around}
          className={`flex flex-wrap justify-between gap-2 border-rule font-mono text-sm ${edge}`}
        >
          {around.previous !== null ? (
            <Link href={`${base}/notes/${around.previous}`} className="inline-flex h-11 items-center">
              ← {fmt(dict.notes.previous, { position: positionLabel(dict, book.anchorUnit, around.previous) })}
            </Link>
          ) : (
            <span />
          )}
          {around.next !== null && (
            <Link href={`${base}/notes/${around.next}`} className="inline-flex h-11 items-center">
              {fmt(dict.notes.next, { position: positionLabel(dict, book.anchorUnit, around.next) })} →
            </Link>
          )}
        </nav>
      );

    return (
      <>
        <FocusHash key={limit} />
        {back}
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
            <p role="status" className="font-mono text-sm text-muted-foreground">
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
  });
}
