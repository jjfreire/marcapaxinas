"use server";

import { and, eq, inArray } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { characters, characterTakes, limits } from "@/db/schema";
import { locales } from "@/i18n/config";
import { nameKey } from "@/lib/discussion";
import { canStillEdit, idSchema, positionError, positionSchema, readerFor, validIds, writerFor, type PositionError } from "@/lib/discussion-actions";
import { type FormState, formValues, parseForm } from "@/lib/forms";
import { notifyBookNews } from "@/lib/notify";
import { canSee, visibleAt } from "@/lib/spoilers";

const createSchema = z.object({
  lang: z.enum(locales),
  bookId: idSchema,
  // Not "name": a control called "name" shadows form.name.
  characterName: z.string().min(1).max(limits.characterName),
  position: positionSchema,
});

type CreateCharacterError = "duplicate" | "invalidForm" | "notAllowed" | PositionError;

export async function createCharacter(_prev: FormState<CreateCharacterError>, formData: FormData): Promise<FormState<CreateCharacterError>> {
  const parsed = createSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { lang, bookId, characterName: name, position } = parsed.data;
  const reader = await writerFor(bookId);
  if (!reader) return { error: "notAllowed" };
  const error = positionError(position, 0, reader.progress);
  if (error) return { error };

  // A name is a duplicate only against characters this reader can see.
  // Checking against hidden ones would reveal them, through the error, a
  // count or the stored casing; two hidden twins get merged by an admin
  // once someone can see both.
  const key = nameKey(name);
  const visibleTwin = await db.$count(
    characters,
    and(eq(characters.bookId, bookId), eq(characters.nameKey, key), visibleAt(characters.position, reader.progress)),
  );
  if (visibleTwin) return { error: "duplicate" };
  const [created] = await db
    .insert(characters)
    .values({ bookId, name: name.trim(), nameKey: key, position, createdBy: reader.member.id })
    .returning({ id: characters.id });
  await notifyBookNews(reader.book, reader.member.id, position);
  // Open the new character's page, as a new note opens its chapter
  // (2026-11-30); see createNote for why the layout is revalidated.
  revalidatePath(`/${lang}`, "layout");
  return { ok: true, nonce: Date.now(), href: `/${lang}/books/${bookId}/characters/${created.id}` };
}

// The character, only if it is in this book and the reader has reached it.
async function visibleCharacter(bookId: string, characterId: string, progress: number) {
  const [row] = await db
    .select({ id: characters.id, position: characters.position })
    .from(characters)
    .where(and(eq(characters.id, characterId), eq(characters.bookId, bookId)));
  return row && canSee(row.position, progress) ? row : null;
}

const takeSchema = z.object({
  bookId: idSchema,
  characterId: idSchema,
  position: positionSchema,
  body: z.string().min(1).max(limits.take),
});

type CreateTakeError = "invalidForm" | "notAllowed" | PositionError;

export async function createTake(_prev: FormState<CreateTakeError>, formData: FormData): Promise<FormState<CreateTakeError>> {
  const parsed = takeSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { bookId, characterId, position, body } = parsed.data;
  const reader = await writerFor(bookId);
  if (!reader) return { error: "notAllowed" };
  const character = await visibleCharacter(bookId, characterId, reader.progress);
  if (!character) return { error: "notAllowed" };
  // A take can't be anchored before the character appears.
  const error = positionError(position, character.position, reader.progress);
  if (error) return { error };

  await db.insert(characterTakes).values({ characterId, memberId: reader.member.id, position, body });
  await notifyBookNews(reader.book, reader.member.id, position);
  refresh();
  return { ok: true, nonce: Date.now() };
}

const editSchema = z.object({ text: z.string().trim().min(1).max(limits.take) });

async function ownTake(bookId: string, takeId: string) {
  if (!validIds({ bookId, takeId })) return null;
  const reader = await readerFor(bookId);
  if (!reader) return null;
  const [take] = await db
    .select({ id: characterTakes.id, memberId: characterTakes.memberId, createdAt: characterTakes.createdAt })
    .from(characterTakes)
    .innerJoin(characters, eq(characterTakes.characterId, characters.id))
    .where(and(eq(characterTakes.id, takeId), eq(characters.bookId, bookId)));
  return take && take.memberId === reader.member.id ? { reader, take } : null;
}

export async function editTake(
  bookId: string,
  takeId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = editSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "saveFailed" };
  const own = await ownTake(bookId, takeId);
  if (!own) return { error: "notAllowed" };
  if (!canStillEdit(own.take.createdAt, own.reader.club)) return { error: "editExpired" };
  await db
    .update(characterTakes)
    .set({ body: parsed.data.text, editedAt: new Date() })
    .where(eq(characterTakes.id, own.take.id));
  refresh();
  return { ok: true, nonce: Date.now() };
}

// Nobody replies to takes, so deleting removes the row.
export async function deleteTake(bookId: string, takeId: string): Promise<FormState> {
  const own = await ownTake(bookId, takeId);
  if (!own) return { error: "notAllowed" };
  await db.delete(characterTakes).where(eq(characterTakes.id, own.take.id));
  refresh();
  return { ok: true, nonce: Date.now() };
}

// --- Admin -------------------------------------------------------------------

const adminSchema = z.object({ lang: z.enum(locales), bookId: idSchema, characterId: idSchema });

async function adminReader(bookId: string) {
  const reader = await readerFor(bookId);
  return reader?.member.isAdmin ? reader : null;
}

export async function deleteCharacter(formData: FormData) {
  const form = parseForm(adminSchema, formData);
  if (!form) return;
  const { lang, bookId, characterId } = form;
  const admin = await adminReader(bookId);
  if (!admin) return;
  // Only characters the admin has reached, like everything else.
  await db
    .delete(characters)
    .where(
      and(
        eq(characters.id, characterId),
        eq(characters.bookId, bookId),
        visibleAt(characters.position, admin.progress),
      ),
    );
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/books/${bookId}/characters`);
}

// Moves the takes to the target and deletes the duplicate. The target
// keeps its own position: moving it earlier could reveal a twist (a
// stranger from ch. 1 who turns out to be someone from ch. 9). Both must be
// characters the admin has reached.
export async function mergeCharacter(formData: FormData) {
  const form = parseForm(adminSchema.extend({ targetId: idSchema }), formData);
  if (!form) return;
  const { lang, bookId, characterId, targetId } = form;
  const admin = await adminReader(bookId);
  if (characterId === targetId || !admin) return;
  const rows = await db
    .select({ id: characters.id })
    .from(characters)
    .where(
      and(
        eq(characters.bookId, bookId),
        inArray(characters.id, [characterId, targetId]),
        visibleAt(characters.position, admin.progress),
      ),
    );
  if (rows.length !== 2) return;
  await db.transaction(async (tx) => {
    await tx.update(characterTakes).set({ characterId: targetId }).where(eq(characterTakes.characterId, characterId));
    await tx.delete(characters).where(eq(characters.id, characterId));
  });
  revalidatePath(`/${lang}`, "layout");
  redirect(`/${lang}/books/${bookId}/characters/${targetId}`);
}
