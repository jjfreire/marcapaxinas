import { Suspense } from "react";

import { PageSkeleton, Panel } from "@/components/blocks";
import { ComposeForm, ComposeReveal } from "@/components/compose-form";
import { AuthorControls } from "@/components/author-controls";
import { Ahead, authorCopy, Byline, PageField, PositionField, TextField } from "@/components/discussion";
import { limits } from "@/db/schema";
import { bookPage, isNewFor } from "@/lib/book-page";
import { renderNow } from "@/lib/data";
import { countAhead, listQuotes, minutesLeftToEdit } from "@/lib/discussion";
import { RichText } from "@/lib/rich-text";

import { createQuote, deleteQuote, editQuote } from "./actions";

export default function QuotesPage({ params }: PageProps<"/[lang]/books/[id]/quotes">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Quotes params={params} />
    </Suspense>
  );
}

async function Quotes({ params }: Pick<PageProps<"/[lang]/books/[id]/quotes">, "params">) {
  const { id } = await params;
  return bookPage(id, "quotes", async ({ book, progress, dict, locale, member, club, isReader, since }) => {
    const [list, ahead, now] = await Promise.all([
      listQuotes(book.id, progress),
      countAhead(book.id, progress),
      renderNow(),
    ]);
    return (
      <>
        {list.length === 0 && <p className="text-muted-foreground">{dict.quotes.empty}</p>}
        {list.map((quote) => (
          <Panel key={quote.id} className="flex flex-col gap-3">
            <blockquote className="border-l-2 border-primary pl-4 font-serif text-lg leading-relaxed">
              <RichText text={quote.text} />
            </blockquote>
            <Byline
              author={quote.author}
              position={quote.position}
              page={quote.page}
              createdAt={quote.createdAt}
              editedAt={quote.editedAt}
              isNew={isNewFor({ member, since }, quote)}
              unit={book.anchorUnit}
              dict={dict}
              locale={locale}
            />
            {quote.author.id === member.id && (
              <AuthorControls
                // A new key after an edit closes the edit form.
                key={quote.editedAt?.getTime() ?? 0}
                id={quote.id}
                text={quote.text}
                max={limits.quote}
                canEdit={minutesLeftToEdit(quote.createdAt, club.editWindowMinutes, now) > 0}
                editAction={editQuote.bind(null, book.id, quote.id)}
                deleteAction={deleteQuote.bind(null, book.id, quote.id)}
                copy={authorCopy(dict, locale, {
                  minutesLeft: minutesLeftToEdit(quote.createdAt, club.editWindowMinutes, now),
                  max: limits.quote,
                })}
              />
            )}
          </Panel>
        ))}
        <Ahead count={ahead.quotes} one={dict.quotes.aheadOne} other={dict.quotes.aheadOther} />
        {isReader && (
          <ComposeReveal label={dict.quotes.add}>
          <Panel>
            <ComposeForm
              action={createQuote}
              hidden={{ bookId: book.id }}
              submitLabel={dict.quotes.submit}
              messages={{
                invalidForm: dict.discussion.saveFailed,
                notAllowed: dict.discussion.notAllowed,
                positionTooFar: dict.discussion.positionTooFar,
                // Only replies have a lower bound the form can miss.
                positionBeforeParent: dict.common.invalidForm,
              }}
            >
              <TextField id="quote-text" name="text" label={dict.quotes.text} max={limits.quote} dict={dict} locale={locale} />
              <PositionField id="quote-position" dict={dict} unit={book.anchorUnit} min={0} progress={progress} />
              {book.anchorUnit === "chapter" && <PageField id="quote-page" dict={dict} />}
            </ComposeForm>
          </Panel>
          </ComposeReveal>
        )}
      </>
    );
  });
}
