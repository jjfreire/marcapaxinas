"use server";

import { and, eq, inArray } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { characters, characterTakes, limits } from "@/db/schema";
import { locales } from "@/i18n/config";
import { nameKey } from "@/lib/discussion";
import {
  canStillEdit,
  idSchema,
  positionError,
  positionSchema,
  readerFor,
} from "@/lib/discussion-actions";
import { type FormState, formValues } from "@/lib/forms";

const createSchema = z.object({
  bookId: idSchema,
  // Not "name": a control called "name" shadows form.name.
  characterName: z.string().min(1).max(limits.characterName),
  position: positionSchema,
});

export async function createCharacter(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = createSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { bookId, characterName: name, position } = parsed.data;
  const reader = await readerFor(bookId);
  if (!reader) return { error: "notAllowed" };
  const error = positionError(position, 0, reader.progress);
  if (error) return { error };

  const key = nameKey(name);
  const [existing] = await db
    .select({ id: characters.id, position: characters.position })
    .from(characters)
    .where(and(eq(characters.bookId, bookId), eq(characters.nameKey, key)));
  if (existing) {
    // Saying "already exists" about a character this reader can't see yet
    // would reveal it. They have just shown the name appears by
    // `position`, so the existing character moves there instead; its
    // takes keep their own positions and stay hidden.
    if (existing.position <= reader.progress) return { error: "duplicate" };
    await db.update(characters).set({ position }).where(eq(characters.id, existing.id));
    refresh();
    return { ok: true, nonce: Date.now() };
  }
  try {
    await db
      .insert(characters)
      .values({ bookId, name: name.trim(), nameKey: key, position, createdBy: reader.member.id });
  } catch {
    // Someone added the same name a moment ago (unique index).
    return { error: "duplicate" };
  }
  refresh();
  return { ok: true, nonce: Date.now() };
}

// The character, only if it is in this book and the reader has reached it.
async function visibleCharacter(bookId: string, characterId: string, progress: number) {
  const [row] = await db
    .select({ id: characters.id, position: characters.position })
    .from(characters)
    .where(and(eq(characters.id, characterId), eq(characters.bookId, bookId)));
  return row && row.position <= progress ? row : null;
}

const takeSchema = z.object({
  bookId: idSchema,
  characterId: idSchema,
  position: positionSchema,
  body: z.string().min(1).max(limits.take),
});

export async function createTake(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = takeSchema.safeParse(formValues(formData));
  if (!parsed.success) return { error: "invalidForm" };
  const { bookId, characterId, position, body } = parsed.data;
  const reader = await readerFor(bookId);
  if (!reader) return { error: "notAllowed" };
  const character = await visibleCharacter(bookId, characterId, reader.progress);
  if (!character) return { error: "notAllowed" };
  // A take can't be anchored before the character appears.
  const error = positionError(position, character.position, reader.progress);
  if (error) return { error };

  await db.insert(characterTakes).values({ characterId, memberId: reader.member.id, position, body });
  refresh();
  return { ok: true, nonce: Date.now() };
}

const editSchema = z.object({ body: z.string().trim().min(1).max(limits.take) });

async function ownTake(bookId: string, takeId: string) {
  const reader = await readerFor(idSchema.parse(bookId));
  if (!reader) return null;
  const [take] = await db
    .select({ id: characterTakes.id, memberId: characterTakes.memberId, createdAt: characterTakes.createdAt })
    .from(characterTakes)
    .innerJoin(characters, eq(characterTakes.characterId, characters.id))
    .where(and(eq(characterTakes.id, idSchema.parse(takeId)), eq(characters.bookId, bookId)));
  return take && take.memberId === reader.member.id ? { reader, take } : null;
}

export async function editTake(bookId: string, takeId: string, formData: FormData) {
  const parsed = editSchema.safeParse(formValues(formData));
  const own = await ownTake(bookId, takeId);
  if (!parsed.success || !own || !canStillEdit(own.take.createdAt, own.reader.club)) return;
  await db
    .update(characterTakes)
    .set({ body: parsed.data.body, editedAt: new Date() })
    .where(eq(characterTakes.id, own.take.id));
  refresh();
}

// Nobody replies to takes, so deleting removes the row.
export async function deleteTake(bookId: string, takeId: string) {
  const own = await ownTake(bookId, takeId);
  if (!own) return;
  await db.delete(characterTakes).where(eq(characterTakes.id, own.take.id));
  refresh();
}

// --- Admin -------------------------------------------------------------------

const adminSchema = z.object({ lang: z.enum(locales), bookId: idSchema, characterId: idSchema });

async function adminReader(bookId: string) {
  const reader = await readerFor(bookId);
  return reader?.member.isAdmin ? reader : null;
}

export async function deleteCharacter(formData: FormData) {
  const { lang, bookId, characterId } = adminSchema.parse(Object.fromEntries(formData));
  if (!(await adminReader(bookId))) return;
  await db.delete(characters).where(and(eq(characters.id, characterId), eq(characters.bookId, bookId)));
  redirect(`/${lang}/books/${bookId}/characters`);
}

// Moves the takes to the target and deletes the duplicate. The target is
// then anchored at the earlier of the two positions, where the name
// first appeared.
export async function mergeCharacter(formData: FormData) {
  const { lang, bookId, characterId, targetId } = adminSchema
    .extend({ targetId: idSchema })
    .parse(Object.fromEntries(formData));
  if (characterId === targetId || !(await adminReader(bookId))) return;
  const rows = await db
    .select({ id: characters.id, position: characters.position })
    .from(characters)
    .where(and(eq(characters.bookId, bookId), inArray(characters.id, [characterId, targetId])));
  const source = rows.find((r) => r.id === characterId);
  const target = rows.find((r) => r.id === targetId);
  if (!source || !target) return;
  await db.transaction(async (tx) => {
    await tx.update(characterTakes).set({ characterId: targetId }).where(eq(characterTakes.characterId, characterId));
    await tx
      .update(characters)
      .set({ position: Math.min(source.position, target.position) })
      .where(eq(characters.id, targetId));
    await tx.delete(characters).where(eq(characters.id, characterId));
  });
  redirect(`/${lang}/books/${bookId}/characters/${targetId}`);
}
