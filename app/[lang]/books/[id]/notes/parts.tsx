// Server-rendered pieces of the notes views: the composer and a thread
// drawn as ruled lines (DESIGN.md, "Note").

import { AuthorControls } from "@/components/author-controls";
import { Panel } from "@/components/blocks";
import { ComposeForm, ComposeReveal } from "@/components/compose-form";
import { authorCopy, Byline, PageField, PositionField, TextField } from "@/components/discussion";
import { limits } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { type BookContext, isNewFor } from "@/lib/book-page";
import { minutesLeftToEdit, type NoteView, type Thread } from "@/lib/discussion";
import { RichText } from "@/lib/rich-text";

import { createNote, deleteNote, editNote } from "../actions";

function messages(ctx: BookContext) {
  return {
    invalidForm: ctx.dict.discussion.saveFailed,
    notAllowed: ctx.dict.discussion.notAllowed,
    positionTooFar: ctx.dict.discussion.positionTooFar,
    positionBeforeParent: ctx.dict.discussion.positionBeforeParent,
  };
}

// A new note, anchored at the viewer's progress unless `position` says
// otherwise (a chapter's page defaults to that chapter). Folded behind
// "Escribir una nota" until asked for.
export function NoteComposer({ ctx, position }: { ctx: BookContext; position?: number }) {
  const { dict, locale, book, progress } = ctx;
  return (
    <ComposeReveal label={dict.notes.write}>
    <Panel>
      <ComposeForm action={createNote} hidden={{ bookId: book.id, lang: locale }} submitLabel={dict.notes.submit} messages={messages(ctx)}>
        <TextField id="note-body" name="body" label={dict.notes.new} max={limits.note} dict={dict} locale={locale} />
        <PositionField
          id="note-position"
          dict={dict}
          unit={book.anchorUnit}
          min={0}
          progress={progress}
          defaultValue={position}
        />
        {book.anchorUnit === "chapter" && <PageField id="note-page" dict={dict} />}
      </ComposeForm>
    </Panel>
    </ComposeReveal>
  );
}

// The byline's id: a thread is named by its note's byline (author and
// date), so focusing it (`?note=`) doesn't read the whole thread out.
export const bylineId = (noteId: string) => `byline-${noteId}`;

function NoteBody({ note, ctx, now, isReply }: { note: NoteView; ctx: BookContext; now: Date; isReply?: boolean }) {
  const { dict, locale, book, club, member } = ctx;
  if (note.body === null) {
    return (
      <p id={isReply ? undefined : bylineId(note.id)} className="italic text-muted-foreground">
        {dict.notes.deleted}
      </p>
    );
  }
  const minutesLeft = minutesLeftToEdit(note.createdAt, club.editWindowMinutes, now);
  return (
    <>
      <Byline
        id={isReply ? undefined : bylineId(note.id)}
        author={note.author}
        position={note.position}
        // A top-level note sits under its position's heading already.
        showPosition={!!isReply}
        page={note.page}
        createdAt={note.createdAt}
        editedAt={note.editedAt}
        isNew={isNewFor(ctx, note)}
        unit={book.anchorUnit}
        dict={dict}
        locale={locale}
      />
      <div className="font-serif text-base">
        <RichText text={note.body} />
      </div>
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

// One note and its replies, as a ruled line of the feed. `anchor` is the
// element id "show more" jumps to (scroll-padding-top on <html> keeps it
// clear of the sticky book bar); `data-note` is what `?note=` focuses
// (FocusHash), with a short highlight while `data-arrived` is set: the
// card's `muted`, widened over the card's padding by two flat shadows.
export function ThreadItem({ thread, ctx, now, anchor }: { thread: Thread; ctx: BookContext; now: Date; anchor: string }) {
  const { dict, locale, book, progress } = ctx;
  return (
    <article
      id={anchor}
      data-note={thread.id}
      aria-labelledby={bylineId(thread.id)}
      tabIndex={-1}
      className="flex flex-col gap-3 border-b border-rule py-4 outline-none transition-[background-color,box-shadow] duration-1000 last:border-b-0 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none data-arrived:bg-muted data-arrived:shadow-[-1rem_0_0_var(--muted),1rem_0_0_var(--muted)]"
    >
      <NoteBody note={thread} ctx={ctx} now={now} />
      {(thread.replies.length > 0 || thread.hiddenReplies > 0) && (
        <ul className="ml-2 flex flex-col gap-4 border-l-2 border-stamp pl-4">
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
          <summary className="inline-flex h-11 cursor-pointer list-none items-center text-sm font-bold tracking-wider uppercase [&::-webkit-details-marker]:hidden">
            {dict.notes.reply}
          </summary>
          <div className="pt-2">
            <ComposeForm
              action={createNote}
              hidden={{ bookId: book.id, parentId: thread.id, lang: locale }}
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
    </article>
  );
}
