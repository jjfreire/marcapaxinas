import { AuthorControls } from "@/components/author-controls";
import { Panel } from "@/components/blocks";
import { ComposeForm, ComposeReveal } from "@/components/compose-form";
import { Byline, TextField } from "@/components/discussion";
import { limits } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { type BookContext, isNewFor } from "@/lib/book-page";
import { countReflections, listReflections } from "@/lib/reflections";
import { RichText } from "@/lib/rich-text";

import { createReflection, deleteReflection, editReflection } from "./actions";
import { FocusWhenMine, ScrollToHash } from "@/components/focus";
import { atEnd } from "@/lib/spoilers";

// How many reflections someone who hasn't finished will find at the end:
// the notes tab says so in its ahead marker (only a number).
export async function reflectionsAhead(ctx: BookContext) {
  return atEnd(ctx.progress, ctx.book.length) ? 0 : countReflections(ctx.book.id);
}

// "Reflexiones finales", on top of a book's notes (decided 2026-11-27),
// for whoever finished the book (or sees it all): they read them and, if
// they read it, leave theirs.
export async function Reflections({ ctx }: { ctx: BookContext }) {
  const { book, progress, dict, locale, member, isReader } = ctx;
  const r = dict.reflections;
  if (!atEnd(progress, book.length)) return null;
  const list = await listReflections(book, progress);
  const mine = list.some((x) => x.author.id === member.id);
  // Nothing to show and nothing to write (someone seeing it all, say).
  if (list.length === 0 && !isReader) return null;
  return (
    <section id="reflections" aria-labelledby="reflections-title" className="flex flex-col gap-3">
      {/* Takes the focus once your own appears (the composer that had it
          is gone after posting). */}
      <FocusWhenMine mine={mine} targetId="reflections-title" />
      <h2 id="reflections-title" tabIndex={-1} className="border-b border-foreground pb-1.5 font-serif text-lg font-bold outline-none">
        {list.length > 0 ? fmt(dict.home.sectionCount, { title: r.title, count: list.length }) : r.title}
      </h2>
      {list.length === 0 && <p className="text-muted-foreground">{r.empty}</p>}
      {list.length > 0 && (
        <ul className="border-b border-rule">
          {list.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 border-b border-rule py-3 last:border-b-0">
              <Byline
                author={item.author}
                position={book.length}
                showPosition={false}
                createdAt={item.createdAt}
                editedAt={item.editedAt}
                isNew={isNewFor(ctx, item)}
                unit={book.anchorUnit}
                dict={dict}
                locale={locale}
              />
              <div className="font-serif text-base">
                <RichText text={item.body} />
              </div>
              {item.author.id === member.id && (
                <AuthorControls
                  key={item.editedAt?.getTime() ?? 0}
                  id={item.id}
                  text={item.body}
                  max={limits.reflection}
                  // No edit window: ideas ripen after the meetup.
                  canEdit
                  editAction={editReflection.bind(null, book.id, item.id)}
                  deleteAction={deleteReflection.bind(null, book.id, item.id)}
                  copy={{
                    edit: dict.discussion.edit,
                    editLabel: dict.discussion.edit,
                    editHint: fmt(dict.discussion.formatting, { max: limits.reflection.toLocaleString(locale) }),
                    editWindow: r.editAnytime,
                    save: dict.discussion.save,
                    delete: dict.discussion.delete,
                    confirmDelete: dict.discussion.confirmDelete,
                    deleteWarning: dict.discussion.deleteWarning,
                    cancel: dict.common.cancel,
                    errors: {
                      saveFailed: dict.discussion.saveFailed,
                      notAllowed: dict.discussion.notAllowed,
                      editExpired: dict.discussion.editExpired,
                    },
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {isReader && !mine && (
        // Where home's "Leave your final reflection" leads.
        <div id="reflection-write" className="scroll-mt-4">
          <ScrollToHash targetId="reflection-write" />
          <ComposeReveal label={r.write}>
            <Panel>
              <ComposeForm
                action={createReflection}
                hidden={{ bookId: book.id }}
                submitLabel={r.submit}
                messages={{
                  invalidForm: dict.discussion.saveFailed,
                  notAllowed: dict.discussion.notAllowed,
                  notFinished: r.notFinished,
                  alreadyWritten: r.alreadyWritten,
                  saveFailed: dict.discussion.saveFailed,
                }}
              >
                <TextField id="reflection-body" name="body" label={r.label} max={limits.reflection} dict={dict} locale={locale} />
              </ComposeForm>
            </Panel>
          </ComposeReveal>
        </div>
      )}
    </section>
  );
}
