import { AuthorControls } from "@/components/author-controls";
import { Panel } from "@/components/blocks";
import { ComposeForm, ComposeReveal } from "@/components/compose-form";
import { Ahead, Byline, TextField } from "@/components/discussion";
import { limits } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { type BookContext, isNewFor } from "@/lib/book-page";
import { countReflections, listReflections } from "@/lib/reflections";
import { RichText } from "@/lib/rich-text";

import { createReflection, deleteReflection, editReflection } from "./actions";

// "Reflexiones finales", on top of a book's notes (decided 2026-11-27).
// Whoever finished the book (or sees it all) reads them and, if they read
// it, leaves theirs; anyone else sees only how many there are.
export async function Reflections({ ctx }: { ctx: BookContext }) {
  const { book, progress, dict, locale, member, isReader } = ctx;
  const r = dict.reflections;
  const finished = progress >= book.length;
  if (!finished) {
    const count = await countReflections(book.id);
    return <Ahead count={count} one={r.aheadOne} other={r.aheadOther} />;
  }
  const list = await listReflections(book, progress);
  const mine = list.some((x) => x.author.id === member.id);
  // Nothing to show and nothing to write (someone seeing it all, say).
  if (list.length === 0 && !isReader) return null;
  return (
    <section id="reflections" aria-labelledby="reflections-title" className="flex flex-col gap-3">
      <h2 id="reflections-title" className="border-b border-foreground pb-1.5 font-serif text-lg font-bold">
        {r.title} ({list.length})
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
                    errors: { saveFailed: dict.discussion.saveFailed, notAllowed: dict.discussion.notAllowed },
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {isReader && !mine && (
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
              }}
            >
              <TextField id="reflection-body" name="body" label={r.label} max={limits.reflection} dict={dict} locale={locale} />
            </ComposeForm>
          </Panel>
        </ComposeReveal>
      )}
    </section>
  );
}
