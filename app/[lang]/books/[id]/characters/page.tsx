import { Suspense } from "react";

import { FormField, PageSkeleton, Panel } from "@/components/blocks";
import { ComposeForm, ComposeReveal } from "@/components/compose-form";
import { Ahead, NewMark, PositionField, positionLabel } from "@/components/discussion";
import { Input } from "@/components/ui/input";
import { limits } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { bookPage } from "@/lib/book-page";
import { IndexRow } from "@/components/book/nav";
import { countAhead, listCharacters } from "@/lib/discussion";
import { newByCharacter } from "@/lib/news";

import { createCharacter } from "./actions";

export default function CharactersPage({ params }: PageProps<"/[lang]/books/[id]/characters">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Characters params={params} />
    </Suspense>
  );
}

async function Characters({ params }: Pick<PageProps<"/[lang]/books/[id]/characters">, "params">) {
  const { id } = await params;
  return bookPage(id, "characters", async ({ book, progress, dict, locale, isReader, member, since }) => {
    const [list, ahead, news] = await Promise.all([
      listCharacters(book.id, progress),
      countAhead(book.id, progress),
      newByCharacter(book.id, member.id, progress, since),
    ]);
    return (
      <>
        {list.length === 0 ? (
          <p className="text-muted-foreground">{dict.characters.empty}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((c) => (
              <li key={c.id}>
                <IndexRow
                  href={`/${locale}/books/${book.id}/characters/${c.id}`}
                  title={
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-serif text-lg leading-snug font-bold">{c.name}</span>
                      {news.has(c.id) && <NewMark dict={dict} />}
                    </span>
                  }
                  detail={
                    <span className="flex flex-wrap gap-x-3">
                      <span>
                        {fmt(dict.characters.appearsAt, { position: positionLabel(dict, book.anchorUnit, c.position) })}
                      </span>
                      <span>
                        {c.takes === 1 ? dict.characters.takesOne : fmt(dict.characters.takesOther, { count: c.takes })}
                      </span>
                    </span>
                  }
                />
              </li>
            ))}
          </ul>
        )}
        <Ahead count={ahead.characters} one={dict.characters.aheadOne} other={dict.characters.aheadOther} />
        {isReader && (
          <ComposeReveal label={dict.characters.add}>
          <Panel>
            <ComposeForm
              action={createCharacter}
              hidden={{ bookId: book.id, lang: locale }}
              submitLabel={dict.characters.submit}
              messages={{
                invalidForm: dict.discussion.saveFailed,
                notAllowed: dict.discussion.notAllowed,
                positionTooFar: dict.discussion.positionTooFar,
                // Only replies have a lower bound the form can miss.
                positionBeforeParent: dict.common.invalidForm,
                duplicate: dict.characters.duplicate,
              }}
            >
              <FormField id="character-name" label={dict.characters.name}>
                <Input id="character-name" name="characterName" required maxLength={limits.characterName} />
              </FormField>
              <PositionField id="character-position" dict={dict} unit={book.anchorUnit} min={0} progress={progress} />
            </ComposeForm>
          </Panel>
          </ComposeReveal>
        )}
      </>
    );
  });
}
