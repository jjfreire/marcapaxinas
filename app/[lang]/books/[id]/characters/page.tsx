import Link from "next/link";
import { Suspense } from "react";

import { FormField, PageSkeleton, Panel } from "@/components/blocks";
import { ComposeForm } from "@/components/compose-form";
import { Ahead, PositionField, positionLabel } from "@/components/discussion";
import { Input } from "@/components/ui/input";
import { limits } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { bookPage } from "@/lib/book-page";
import { countAhead, listCharacters } from "@/lib/discussion";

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
  return bookPage(id, "characters", async ({ book, progress, dict, locale, isReader }) => {
    const [list, ahead] = await Promise.all([listCharacters(book.id, progress), countAhead(book.id, progress)]);
    return (
      <>
        {list.length === 0 ? (
          <p className="text-muted-foreground">{dict.characters.empty}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/${locale}/books/${book.id}/characters/${c.id}`}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10 hover:bg-muted"
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{c.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {fmt(dict.characters.appearsAt, { position: positionLabel(dict, book.anchorUnit, c.position) })}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {c.takes === 1 ? dict.characters.takesOne : fmt(dict.characters.takesOther, { count: c.takes })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Ahead count={ahead.characters} one={dict.characters.aheadOne} other={dict.characters.aheadOther} />
        {isReader && (
          <Panel>
            <ComposeForm
              action={createCharacter}
              hidden={{ bookId: book.id }}
              submitLabel={dict.characters.add}
              messages={{
                invalidForm: dict.discussion.saveFailed,
                notAllowed: dict.discussion.notAllowed,
                positionTooFar: dict.discussion.positionTooFar,
                duplicate: dict.characters.duplicate,
              }}
            >
              <FormField id="character-name" label={dict.characters.name}>
                <Input id="character-name" name="characterName" required maxLength={limits.characterName} />
              </FormField>
              <PositionField id="character-position" dict={dict} unit={book.anchorUnit} min={0} progress={progress} />
            </ComposeForm>
          </Panel>
        )}
      </>
    );
  });
}
