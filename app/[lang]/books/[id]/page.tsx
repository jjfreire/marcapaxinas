import { Suspense } from "react";

import { AuthorControls } from "@/components/author-controls";
import { PageSkeleton, Panel } from "@/components/blocks";
import { ComposeForm } from "@/components/compose-form";
import { Ahead, authorCopy, Byline, PageField, PositionField, positionLabel, TextField } from "@/components/discussion";
import { limits } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { type BookContext, bookPage } from "@/lib/book-page";
import { countAhead, listThreads, minutesLeftToEdit, type NoteView, renderNow, type Thread } from "@/lib/discussion";
import { RichText } from "@/lib/rich-text";

import { createNote, deleteNote, editNote } from "./actions";

export default function NotesPage({ params }: PageProps<"/[lang]/books/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Notes params={params} />
    </Suspense>
  );
}

async function Notes({ params }: Pick<PageProps<"/[lang]/books/[id]">, "params">) {
  const { id } = await params;
  return bookPage(id, "notes", async (ctx) => {
    const [threads, ahead, now] = await Promise.all([
      listThreads(ctx.book.id, ctx.progress),
      countAhead(ctx.book.id, ctx.progress),
      renderNow(),
    ]);
    // Group by position, so the feed reads like the book: chapter by chapter.
    const groups = new Map<number, Thread[]>();
    for (const t of threads) groups.set(t.position, [...(groups.get(t.position) ?? []), t]);

    return (
      <>
        {threads.length === 0 && <p className="text-muted-foreground">{ctx.dict.notes.empty}</p>}
        {[...groups.entries()].map(([position, list]) => (
          <section key={position} className="flex flex-col gap-3">
            <h2 className="flex items-center gap-3 font-mono text-sm font-bold tracking-widest text-muted-foreground uppercase">
              {positionLabel(ctx.dict, ctx.book.anchorUnit, position)}
              <span className="h-px flex-1 bg-rule" aria-hidden />
            </h2>
            {list.map((thread) => (
              <ThreadCard key={thread.id} thread={thread} ctx={ctx} now={now} />
            ))}
          </section>
        ))}
        <Ahead count={ahead.notes} one={ctx.dict.notes.aheadOne} other={ctx.dict.notes.aheadOther} />
        {ctx.isReader && <NoteComposer ctx={ctx} />}
      </>
    );
  });
}

function messages(ctx: BookContext) {
  return {
    invalidForm: ctx.dict.discussion.saveFailed,
    notAllowed: ctx.dict.discussion.notAllowed,
    positionTooFar: ctx.dict.discussion.positionTooFar,
    positionBeforeParent: ctx.dict.discussion.positionBeforeParent,
  };
}

function NoteComposer({ ctx }: { ctx: BookContext }) {
  const { dict, locale, book, progress } = ctx;
  return (
    <Panel>
      <ComposeForm action={createNote} hidden={{ bookId: book.id }} submitLabel={dict.notes.submit} messages={messages(ctx)}>
        <TextField id="note-body" name="body" label={dict.notes.new} max={limits.note} dict={dict} locale={locale} />
        <PositionField id="note-position" dict={dict} unit={book.anchorUnit} min={0} progress={progress} />
        {book.anchorUnit === "chapter" && <PageField id="note-page" dict={dict} />}
      </ComposeForm>
    </Panel>
  );
}

function NoteBody({
  note,
  ctx,
  now,
  isReply,
}: {
  note: NoteView;
  ctx: BookContext;
  now: Date;
  isReply?: boolean;
}) {
  const { dict, locale, book, club, member } = ctx;
  if (note.body === null) {
    return <p className="italic text-muted-foreground">{dict.notes.deleted}</p>;
  }
  const minutesLeft = minutesLeftToEdit(note.createdAt, club.editWindowMinutes, now);
  return (
    <>
      <Byline
        author={note.author}
        position={note.position}
        // A top-level note sits under its position's heading already.
        showPosition={isReply}
        page={note.page}
        createdAt={note.createdAt}
        editedAt={note.editedAt}
        unit={book.anchorUnit}
        dict={dict}
        locale={locale}
      />
      <RichText text={note.body} />
      {note.author.id === member.id && (
        <AuthorControls
          // A new key after an edit closes the edit form.
          key={note.editedAt?.getTime() ?? 0}
          id={note.id}
          text={note.body}
          max={limits.note}
          canEdit={minutesLeft > 0}
          editAction={editNote.bind(null, book.id, note.id)}
          deleteAction={deleteNote.bind(null, book.id, note.id)}
          copy={authorCopy(dict, locale, {
            minutesLeft,
            max: limits.note,
            deleteHint: isReply ? undefined : dict.notes.deleteHint,
          })}
        />
      )}
    </>
  );
}

function ThreadCard({ thread, ctx, now }: { thread: Thread; ctx: BookContext; now: Date }) {
  const { dict, locale, book, progress } = ctx;
  return (
    <Panel className="flex flex-col gap-3">
      <NoteBody note={thread} ctx={ctx} now={now} />
      {(thread.replies.length > 0 || thread.hiddenReplies > 0) && (
        <ul className="flex flex-col gap-4 border-l-2 border-stamp pl-4">
          {thread.replies.map((reply) => (
            <li key={reply.id} className="flex flex-col gap-2">
              <NoteBody note={reply} ctx={ctx} now={now} isReply />
            </li>
          ))}
          {thread.hiddenReplies > 0 && (
            <li className="text-sm text-muted-foreground">
              {thread.hiddenReplies === 1
                ? dict.notes.repliesAheadOne
                : fmt(dict.notes.repliesAheadOther, { count: thread.hiddenReplies })}
            </li>
          )}
        </ul>
      )}
      {thread.body !== null && ctx.isReader && (
        <details className="group">
          <summary className="inline-flex h-11 cursor-pointer list-none items-center rounded-lg text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">
            {dict.notes.reply}
          </summary>
          <div className="pt-2">
            <ComposeForm
              action={createNote}
              hidden={{ bookId: book.id, parentId: thread.id }}
              submitLabel={dict.notes.replySubmit}
              messages={messages(ctx)}
            >
              <TextField
                id={`reply-${thread.id}`}
                name="body"
                label={dict.notes.replyLabel}
                max={limits.note}
                dict={dict}
                locale={locale}
              />
              <PositionField
                id={`reply-position-${thread.id}`}
                dict={dict}
                unit={book.anchorUnit}
                min={thread.position}
                progress={progress}
              />
            </ComposeForm>
          </div>
        </details>
      )}
    </Panel>
  );
}
