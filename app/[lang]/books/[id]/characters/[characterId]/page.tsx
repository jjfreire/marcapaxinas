import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormField, PageSkeleton, Panel } from "@/components/blocks";
import { ComposeForm } from "@/components/compose-form";
import { Ahead, AuthorControls, Byline, PositionField, positionLabel, TextField } from "@/components/discussion";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { limits } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { bookPage } from "@/lib/book-page";
import {
  countHiddenTakes,
  getCharacter,
  listCharacters,
  listTakes,
  minutesLeftToEdit,
  renderNow,
} from "@/lib/discussion";
import { RichText } from "@/lib/rich-text";

import { createTake, deleteCharacter, deleteTake, editTake, mergeCharacter } from "../actions";

type Props = PageProps<"/[lang]/books/[id]/characters/[characterId]">;

export default function CharacterPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Character params={params} />
    </Suspense>
  );
}

async function Character({ params }: Pick<Props, "params">) {
  const { id, characterId } = await params;
  return bookPage(id, "characters", async (ctx) => {
    const { book, progress, dict, locale, member, club } = ctx;
    // Not found also when the viewer hasn't reached where it appears.
    const character = await getCharacter(book.id, characterId, progress);
    if (!character) notFound();
    const [takes, hidden, others, now] = await Promise.all([
      listTakes(character.id, progress),
      countHiddenTakes(character.id, progress),
      member.isAdmin ? listCharacters(book.id, progress) : Promise.resolve([]),
      renderNow(),
    ]);

    return (
      <>
        <Link
          href={`/${locale}/books/${book.id}/characters`}
          className="-mt-2 inline-flex h-11 items-center self-start text-sm text-primary"
        >
          ← {dict.characters.back}
        </Link>
        <header className="-mt-3 flex flex-col">
          <h2 className="font-serif text-2xl font-semibold">{character.name}</h2>
          <p className="text-sm text-muted-foreground">
            {fmt(dict.characters.appearsAt, { position: positionLabel(dict, book.anchorUnit, character.position) })}
          </p>
        </header>

        {takes.length === 0 && <p className="text-muted-foreground">{dict.characters.takesEmpty}</p>}
        {takes.map((take) => (
          <Panel key={take.id} className="flex flex-col gap-2">
            <Byline
              author={take.author}
              position={take.position}
              createdAt={take.createdAt}
              editedAt={take.editedAt}
              unit={book.anchorUnit}
              dict={dict}
              locale={locale}
            />
            <RichText text={take.body} />
            {take.author.id === member.id && (
              <AuthorControls
                // A new key after an edit closes the open edit form.
                key={take.editedAt?.getTime() ?? 0}
                dict={dict}
                minutesLeft={minutesLeftToEdit(take.createdAt, club.editWindowMinutes, now)}
                editAction={editTake.bind(null, book.id, take.id)}
                deleteAction={deleteTake.bind(null, book.id, take.id)}
                textName="body"
                text={take.body}
                max={limits.take}
              />
            )}
          </Panel>
        ))}
        <Ahead count={hidden} dict={dict} />

        <Panel>
          <ComposeForm
            action={createTake}
            hidden={{ bookId: book.id, characterId: character.id }}
            submitLabel={dict.characters.takeSubmit}
            messages={{
              invalidForm: dict.common.invalidForm,
              notAllowed: dict.discussion.notAllowed,
              positionTooFar: dict.discussion.positionTooFar,
              positionBeforeParent: dict.characters.takeBeforeCharacter,
            }}
          >
            <TextField id="take-body" name="body" label={dict.characters.newTake} max={limits.take} dict={dict} />
            <PositionField
              id="take-position"
              dict={dict}
              unit={book.anchorUnit}
              min={character.position}
              progress={progress}
            />
          </ComposeForm>
        </Panel>

        {member.isAdmin && (
          <Panel className="flex flex-col gap-4">
            <h3 className="font-medium">{dict.characters.adminTitle}</h3>
            {others.length > 1 && (
              <form action={mergeCharacter} className="flex flex-col gap-3">
                <input type="hidden" name="lang" value={locale} />
                <input type="hidden" name="bookId" value={book.id} />
                <input type="hidden" name="characterId" value={character.id} />
                <FormField id="merge-target" label={dict.characters.mergeInto} hint={dict.characters.mergeHint}>
                  <NativeSelect id="merge-target" name="targetId" required defaultValue="">
                    <NativeSelectOption value="" disabled>
                      …
                    </NativeSelectOption>
                    {others
                      .filter((c) => c.id !== character.id)
                      .map((c) => (
                        <NativeSelectOption key={c.id} value={c.id}>
                          {c.name}
                        </NativeSelectOption>
                      ))}
                  </NativeSelect>
                </FormField>
                <Button type="submit" variant="outline" className="self-start">
                  {dict.characters.merge}
                </Button>
              </form>
            )}
            <form action={deleteCharacter} className="flex flex-col gap-3">
              <input type="hidden" name="lang" value={locale} />
              <input type="hidden" name="bookId" value={book.id} />
              <input type="hidden" name="characterId" value={character.id} />
              <p className="text-sm text-muted-foreground">{dict.characters.deleteCharacterHint}</p>
              <Button type="submit" variant="destructive" className="self-start">
                {dict.characters.deleteCharacter}
              </Button>
            </form>
          </Panel>
        )}
      </>
    );
  });
}
