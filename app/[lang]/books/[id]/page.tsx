import { Suspense } from "react";

import { PageSkeleton, Panel } from "@/components/blocks";
import { ComposeForm } from "@/components/compose-form";
import {
  Ahead,
  AuthorControls,
  Byline,
  PageField,
  PositionField,
  positionLabel,
  TextField,
} from "@/components/discussion";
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
        <NoteComposer ctx={ctx} />
        {threads.length === 0 && <p className="text-muted-foreground">{ctx.dict.notes.empty}</p>}
        {[...groups.entries()].map(([position, list]) => (
          <section key={position} className="flex flex-col gap-3">
            <h2 className="font-serif text-lg font-semibold">
              {positionLabel(ctx.dict, ctx.book.anchorUnit, position)}
            </h2>
            {list.map((thread) => (
              <ThreadCard key={thread.id} thread={thread} ctx={ctx} now={now} />
            ))}
          </section>
        ))}
        <Ahead count={ahead.notes} dict={ctx.dict} />
      </>
    );
  });
}

function messages(ctx: BookContext) {
  return {
    invalidForm: ctx.dict.common.invalidForm,
    notAllowed: ctx.dict.discussion.notAllowed,
    positionTooFar: ctx.dict.discussion.positionTooFar,
    positionBeforeParent: ctx.dict.discussion.positionBeforeParent,
  };
}

function NoteComposer({ ctx }: { ctx: BookContext }) {
  return (
    <Panel>
      <ComposeForm
        action={createNote}
        hidden={{ bookId: ctx.book.id }}
        submitLabel={ctx.dict.notes.submit}
        messages={messages(ctx)}
      >
        <TextField id="note-body" name="body" label={ctx.dict.notes.new} max={limits.note} dict={ctx.dict} />
        <PositionField id="note-position" dict={ctx.dict} unit={ctx.book.anchorUnit} min={0} progress={ctx.progress} />
        {ctx.book.anchorUnit === "chapter" && <PageField id="note-page" dict={ctx.dict} />}
      </ComposeForm>
    </Panel>
  );
}

function NoteBody({ note, ctx, now, deleteHint }: { note: NoteView; ctx: BookContext; now: Date; deleteHint?: string }) {
  if (note.body === null) {
    return <p className="italic text-muted-foreground">{ctx.dict.notes.deleted}</p>;
  }
  const mine = note.author.id === ctx.member.id;
  return (
    <>
      <Byline
        author={note.author}
        position={note.position}
        page={note.page}
        createdAt={note.createdAt}
        editedAt={note.editedAt}
        unit={ctx.book.anchorUnit}
        dict={ctx.dict}
        locale={ctx.locale}
      />
      <RichText text={note.body} />
      {mine && (
        <AuthorControls
                // A new key after an edit closes the open edit form.
                key={note.editedAt?.getTime() ?? 0}
          dict={ctx.dict}
          minutesLeft={minutesLeftToEdit(note.createdAt, ctx.club.editWindowMinutes, now)}
          editAction={editNote.bind(null, ctx.book.id, note.id)}
          deleteAction={deleteNote.bind(null, ctx.book.id, note.id)}
          textName="body"
          text={note.body}
          max={limits.note}
          deleteHint={deleteHint}
        />
      )}
    </>
  );
}

function ThreadCard({ thread, ctx, now }: { thread: Thread; ctx: BookContext; now: Date }) {
  const { dict } = ctx;
  return (
    <Panel className="flex flex-col gap-3">
      <NoteBody note={thread} ctx={ctx} now={now} deleteHint={dict.notes.deleteHint} />
      {(thread.replies.length > 0 || thread.hiddenReplies > 0) && (
        <ul className="flex flex-col gap-4 border-l-2 border-border pl-4">
          {thread.replies.map((reply) => (
            <li key={reply.id} className="flex flex-col gap-2">
              <NoteBody note={reply} ctx={ctx} now={now} />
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
      {thread.body !== null && (
        <details>
          <summary className="inline-flex h-11 cursor-pointer list-none items-center text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">
            {dict.notes.reply}
          </summary>
          <div className="pt-2">
            <ComposeForm
              action={createNote}
              hidden={{ bookId: ctx.book.id, parentId: thread.id }}
              submitLabel={dict.notes.replySubmit}
              messages={messages(ctx)}
            >
              <TextField id={`reply-${thread.id}`} name="body" label={dict.notes.reply} max={limits.note} dict={dict} />
              <PositionField
                id={`reply-position-${thread.id}`}
                dict={dict}
                unit={ctx.book.anchorUnit}
                min={thread.position}
                progress={ctx.progress}
              />
            </ComposeForm>
          </div>
        </details>
      )}
    </Panel>
  );
}
