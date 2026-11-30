import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormField, PageSkeleton, Panel } from "@/components/blocks";
import { ComposeForm, ComposeReveal } from "@/components/compose-form";
import { AuthorControls } from "@/components/author-controls";
import { Ahead, authorCopy, Byline, PositionField, positionLabel, TextField } from "@/components/discussion";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { limits } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { bookPage, Crumb, isNewFor, Neighbours } from "@/lib/book-page";
import {
  characterNeighbours,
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

// Admin actions ask once more before acting: they can't be undone.
const confirmSummary =
  "-ml-3 inline-flex h-11 cursor-pointer list-none items-center rounded-lg px-3 text-muted-foreground hover:bg-muted [&::-webkit-details-marker]:hidden";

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
    const canAdmin = member.isAdmin && !ctx.peeking;
    // Not found also when the viewer hasn't reached where it appears.
    const character = await getCharacter(book.id, characterId, progress);
    if (!character) notFound();
    const [takes, hidden, others, around, now] = await Promise.all([
      listTakes(character.id, progress),
      countHiddenTakes(character.id, progress),
      // Admin tools act on the admin's real progress; while peeking the page
      // shows more than that, so they'd silently do nothing: hide them.
      canAdmin ? listCharacters(book.id, progress) : Promise.resolve([]),
      characterNeighbours(book.id, character.id, progress),
      renderNow(),
    ]);
    const list = `/${locale}/books/${book.id}/characters`;
    const at = (c: { id: string; name: string } | null) => c && { href: `${list}/${c.id}`, label: c.name };

    return (
      <>
        {/* "PERSONAJES ›" right above the name: the way up to the list. */}
        <div className="flex flex-col">
          <Crumb parent={{ href: list, label: dict.bookPage.tabs.characters }} dict={dict} />
          <header className="flex flex-col">
            <h2 className="font-serif text-3xl font-semibold">{character.name}</h2>
            <p className="text-sm text-muted-foreground">
              {fmt(dict.characters.appearsAt, { position: positionLabel(dict, book.anchorUnit, character.position) })}
            </p>
          </header>
        </div>
        {/* The way sideways, in the list's order, among the characters the
            viewer has reached. */}
        <Neighbours
          label={dict.characters.around}
          previous={at(around.previous)}
          next={at(around.next)}
          dict={dict}
          className="-mt-3 border-b pb-2"
        />

        {takes.length === 0 && <p className="text-muted-foreground">{dict.characters.takesEmpty}</p>}
        {takes.map((take) => (
          <Panel key={take.id} className="flex flex-col gap-2">
            <Byline
              author={take.author}
              position={take.position}
              createdAt={take.createdAt}
              editedAt={take.editedAt}
              isNew={isNewFor(ctx, take)}
              unit={book.anchorUnit}
              dict={dict}
              locale={locale}
            />
            <RichText text={take.body} />
            {take.author.id === member.id && (
              <AuthorControls
                // A new key after an edit closes the edit form.
                key={take.editedAt?.getTime() ?? 0}
                id={take.id}
                text={take.body}
                max={limits.take}
                canEdit={minutesLeftToEdit(take.createdAt, club.editWindowMinutes, now) > 0}
                editAction={editTake.bind(null, book.id, take.id)}
                deleteAction={deleteTake.bind(null, book.id, take.id)}
                copy={authorCopy(dict, locale, {
                  minutesLeft: minutesLeftToEdit(take.createdAt, club.editWindowMinutes, now),
                  max: limits.take,
                })}
              />
            )}
          </Panel>
        ))}
        <Ahead count={hidden} one={dict.characters.takesAheadOne} other={dict.characters.takesAheadOther} />

        {ctx.isReader && (
          <ComposeReveal label={dict.characters.writeTake}>
          <Panel>
            <ComposeForm
              action={createTake}
              hidden={{ bookId: book.id, characterId: character.id }}
              submitLabel={dict.characters.takeSubmit}
              messages={{
                invalidForm: dict.discussion.saveFailed,
                notAllowed: dict.discussion.notAllowed,
                positionTooFar: dict.discussion.positionTooFar,
                positionBeforeParent: dict.characters.takeBeforeCharacter,
              }}
            >
              <TextField id="take-body" name="body" label={dict.characters.newTake} max={limits.take} dict={dict} locale={locale} />
              <PositionField
                id="take-position"
                dict={dict}
                unit={book.anchorUnit}
                min={character.position}
                progress={progress}
              />
            </ComposeForm>
          </Panel>
          </ComposeReveal>
        )}

        {canAdmin && (
          <Panel className="flex flex-col gap-2">
            <h3 className="font-medium">{dict.characters.adminTitle}</h3>
            {others.length > 1 && (
              <details>
                <summary className={confirmSummary}>{dict.characters.merge}</summary>
                <form action={mergeCharacter} className="flex flex-col gap-3 pt-2">
                  <input type="hidden" name="lang" value={locale} />
                  <input type="hidden" name="bookId" value={book.id} />
                  <input type="hidden" name="characterId" value={character.id} />
                  <FormField id="merge-target" label={dict.characters.mergeInto} hint={dict.characters.mergeHint}>
                    <NativeSelect id="merge-target" name="targetId" required defaultValue="">
                      <NativeSelectOption value="" disabled>
                        {dict.characters.mergePlaceholder}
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
                    {dict.characters.confirmMerge}
                  </Button>
                </form>
              </details>
            )}
            <details>
              <summary className={confirmSummary}>{dict.characters.deleteCharacter}</summary>
              <form action={deleteCharacter} className="flex flex-col gap-3 pt-2">
                <input type="hidden" name="lang" value={locale} />
                <input type="hidden" name="bookId" value={book.id} />
                <input type="hidden" name="characterId" value={character.id} />
                <p className="text-sm text-muted-foreground">{dict.characters.deleteCharacterHint}</p>
                <Button type="submit" variant="destructive" className="self-start">
                  {dict.characters.confirmDeleteCharacter}
                </Button>
              </form>
            </details>
          </Panel>
        )}
      </>
    );
  }, { level: "item" });
}
