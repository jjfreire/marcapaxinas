// Test fixtures written straight into the e2e database (the real one the
// server uses, not a mock): members with a session cookie, books and
// progress. Lets a spec start from the state it needs without walking
// the whole join flow again.

import { createHash, randomBytes, randomUUID } from "node:crypto";

import { createClient } from "@libsql/client";
import type { Browser, Page } from "@playwright/test";

import { E2E_CRON_SECRET, E2E_INVITE_CODE } from "./server-env";

export const BASE_URL = `http://localhost:${process.env.E2E_PORT ?? 3100}`;
// The server writes to the same file; wait for its lock instead of
// failing. `timeout` applies to every connection the client opens (a
// PRAGMA would only reach the first one).
const db = createClient({ url: "file:./data/e2e.db", timeout: 5000 });

export async function ensureClub(editWindowMinutes = 10) {
  await db.execute("INSERT OR IGNORE INTO club (id, name) VALUES (1, 'Club de proba')");
  await db.execute({ sql: "UPDATE club SET edit_window_minutes = ? WHERE id = 1", args: [editWindowMinutes] });
}

export async function newMember(
  browser: Browser,
  name: string,
  { admin = false, avatar = "📚" }: { admin?: boolean; avatar?: string | null } = {},
): Promise<{ id: string; page: Page }> {
  await ensureClub();
  const id = randomUUID();
  await db.execute({
    sql: "INSERT INTO members (id, name, avatar, is_admin, locale) VALUES (?, ?, ?, ?, 'es')",
    args: [id, name, avatar, admin ? 1 : 0],
  });
  const token = randomBytes(32).toString("base64url");
  await db.execute({
    sql: "INSERT INTO sessions (token_hash, member_id) VALUES (?, ?)",
    args: [createHash("sha256").update(token).digest("hex"), id],
  });
  const context = await browser.newContext({ locale: "es-ES" });
  await context.addCookies([
    { name: "mp_session", value: token, url: BASE_URL },
    { name: "mp_locale", value: "es", url: BASE_URL },
  ]);
  return { id, page: await context.newPage() };
}

// `monthOffset`: 0 for this month, -1 for last month, 1 for next month.
export async function newBook(
  title: string,
  length = 20,
  {
    monthOffset = 0,
    author = "Autora de proba",
    id = randomUUID(),
  }: { monthOffset?: number; author?: string; id?: string } = {},
): Promise<string> {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  await db.execute({
    sql: "INSERT INTO books (id, title, author, month, anchor_unit, length) VALUES (?, ?, ?, ?, 'chapter', ?)",
    args: [id, title, author, month, length],
  });
  return id;
}

// When a book was added, `secondsAgo` before now.
export async function backdateBook(bookId: string, secondsAgo: number) {
  await db.execute({ sql: "UPDATE books SET created_at = unixepoch() - ? WHERE id = ?", args: [secondsAgo, bookId] });
}

export async function setProgress(memberId: string, bookId: string, position: number) {
  await db.execute({
    sql: "INSERT INTO progress (member_id, book_id, position) VALUES (?, ?, ?) ON CONFLICT (member_id, book_id) DO UPDATE SET position = excluded.position",
    args: [memberId, bookId, position],
  });
}

// By name, ignoring case; pass `exact` to tell same-name twins apart.
export async function characterId(bookId: string, name: string, exact?: string): Promise<string> {
  const r = await db.execute({
    sql: exact
      ? "SELECT id FROM characters WHERE book_id = ? AND name_key = ? AND name = ?"
      : "SELECT id FROM characters WHERE book_id = ? AND name_key = ?",
    args: exact ? [bookId, name.toLowerCase(), exact] : [bookId, name.toLowerCase()],
  });
  return String(r.rows[0]?.id);
}

// Takes everyone made by earlier specs out of the club (the same soft
// removal the app does), for specs that need to know exactly who is in it,
// like the member-management one. Their writing stays, as in the app.
// Pass `id` to mark only that member, keeping their sessions (the app
// deletes them), to check that a leftover session is refused anyway.
export async function emptyClub(id?: string) {
  await db.execute({
    sql: `UPDATE members SET removed_at = unixepoch(), is_admin = 0 WHERE removed_at IS NULL${id ? " AND id = ?" : ""}`,
    args: id ? [id] : [],
  });
}

// Who is still in the club, and how many of them are admins.
export async function clubCounts(): Promise<{ members: number; admins: number }> {
  const r = await db.execute(
    "SELECT count(*) AS members, coalesce(sum(is_admin), 0) AS admins FROM members WHERE removed_at IS NULL",
  );
  return { members: Number(r.rows[0].members), admins: Number(r.rows[0].admins) };
}

// A top-level note, written straight into the database; `secondsAgo`
// dates it back, to be sure of where it falls in its feed.
export async function newNote(bookId: string, memberId: string, position: number, body: string, secondsAgo = 0) {
  const id = randomUUID();
  await db.execute({
    sql: "INSERT INTO notes (id, book_id, member_id, position, body, created_at) VALUES (?, ?, ?, ?, ?, unixepoch() - ?)",
    args: [id, bookId, memberId, position, body, secondsAgo],
  });
  return id;
}

// The join link in force: the seed until a removal or "Change the link".
export async function invitePath(lang = "es"): Promise<string> {
  const { rows } = await db.execute("SELECT invite_code FROM club WHERE id = 1");
  return `/${lang}/join/${rows[0]?.invite_code ?? E2E_INVITE_CODE}`;
}

// What Vercel's daily cron does: one pass of the clock (lib/notify-due.ts).
export async function runCron(): Promise<number> {
  const res = await fetch(`${BASE_URL}/api/cron`, { headers: { authorization: `Bearer ${E2E_CRON_SECRET}` } });
  return res.status;
}

export async function setClubTimeZone(zone: string) {
  await db.execute({ sql: "UPDATE club SET time_zone = ? WHERE id = 1", args: [zone] });
}

export async function clubTimeZone(): Promise<string> {
  const { rows } = await db.execute("SELECT time_zone FROM club WHERE id = 1");
  return String(rows[0].time_zone);
}

// A vote's deadlines as stored (instants).
export async function voteDeadlines(voteId: string): Promise<{ suggestUntil: Date; voteUntil: Date }> {
  const r = await db.execute({ sql: "SELECT suggest_until, vote_until FROM votes WHERE id = ?", args: [voteId] });
  return {
    suggestUntil: new Date(Number(r.rows[0].suggest_until) * 1000),
    voteUntil: new Date(Number(r.rows[0].vote_until) * 1000),
  };
}

// A quote, written straight into the database.
export async function newQuote(bookId: string, memberId: string, position: number, text: string) {
  await db.execute({
    sql: "INSERT INTO quotes (id, book_id, member_id, position, text) VALUES (?, ?, ?, ?, ?)",
    args: [randomUUID(), bookId, memberId, position, text],
  });
}

// A device subscribed to push, pointing at a fake push service.
export async function newPushSubscription(memberId: string, endpoint: string, p256dh: string, auth: string) {
  // Tied to one of the member's sessions, as the app does.
  const session = await db.execute({ sql: "SELECT token_hash FROM sessions WHERE member_id = ? LIMIT 1", args: [memberId] });
  await db.execute({
    sql: "INSERT INTO push_subscriptions (endpoint, member_id, session_hash, p256dh, auth) VALUES (?, ?, ?, ?, ?)",
    args: [endpoint, memberId, session.rows[0].token_hash, p256dh, auth],
  });
}

// A vote whose call ended `hoursAgo` hours ago, voting still open, with
// a suggestion from each of `by`.
export async function newVotingVote(month: string, by: string[], hoursAgo = 1): Promise<string> {
  const id = randomUUID();
  const now = Math.floor(Date.now() / 1000);
  await db.execute({
    sql: "INSERT INTO votes (id, month, suggest_until, vote_until) VALUES (?, ?, ?, ?)",
    args: [id, month, now - hoursAgo * 3600, now + 3 * 24 * 3600],
  });
  for (const [i, memberId] of by.entries()) {
    await db.execute({
      sql: "INSERT INTO suggestions (id, vote_id, member_id, title, author, anchor_unit, length) VALUES (?, ?, ?, ?, 'Alguén', 'chapter', 10)",
      args: [randomUUID(), id, memberId, `Candidato ${i + 1}`],
    });
  }
  return id;
}

export async function setMeeting(bookId: string, at: string | null, place: string | null = null) {
  await db.execute({ sql: "UPDATE books SET meeting_at = ?, meeting_place = ? WHERE id = ?", args: [at, place, bookId] });
}

// Lets the morning reminders run again today (they run once a day).
export async function resetDailyReminders() {
  await db.execute("DELETE FROM notification_events WHERE key LIKE 'daily:%'");
}

export async function cancelVote(voteId: string) {
  await db.execute({ sql: "UPDATE votes SET cancelled_at = unixepoch() WHERE id = ?", args: [voteId] });
}

// A reply to a note, written straight into the database.
export async function newReply(bookId: string, memberId: string, parentId: string, position: number, body: string) {
  await db.execute({
    sql: "INSERT INTO notes (id, book_id, member_id, parent_id, position, body) VALUES (?, ?, ?, ?, ?, ?)",
    args: [randomUUID(), bookId, memberId, parentId, position, body],
  });
}

// A character, written straight into the database; returns its id.
export async function newCharacter(bookId: string, memberId: string, name: string, position: number) {
  const id = randomUUID();
  await db.execute({
    sql: "INSERT INTO characters (id, book_id, name, name_key, position, created_by) VALUES (?, ?, ?, ?, ?, ?)",
    args: [id, bookId, name, name.trim().toLowerCase(), position, memberId],
  });
  return id;
}

export async function newTake(characterId: string, memberId: string, position: number, body: string) {
  await db.execute({
    sql: "INSERT INTO character_takes (id, character_id, member_id, position, body) VALUES (?, ?, ?, ?, ?)",
    args: [randomUUID(), characterId, memberId, position, body],
  });
}

// A final reflection, written straight into the database.
export async function newReflection(bookId: string, memberId: string, body: string) {
  await db.execute({
    sql: "INSERT INTO reflections (id, book_id, member_id, body) VALUES (?, ?, ?, ?)",
    args: [randomUUID(), bookId, memberId, body],
  });
}

// The author deletes a note: its text goes, the row stays.
export async function deleteNote(id: string) {
  await db.execute({ sql: "UPDATE notes SET body = NULL, deleted_at = unixepoch() WHERE id = ?", args: [id] });
}

// A reader's row as M6 sees it: when they joined, and when they finished
// (null: not finished). Times are instants; stored as unix seconds.
export async function setReading(
  memberId: string,
  bookId: string,
  position: number,
  { joinedAt = new Date(), finishedAt = null }: { joinedAt?: Date; finishedAt?: Date | null } = {},
) {
  const s = (d: Date | null) => (d ? Math.floor(d.getTime() / 1000) : null);
  await db.execute({
    sql: `INSERT INTO progress (member_id, book_id, position, joined_at, finished_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (member_id, book_id) DO UPDATE SET position = excluded.position, joined_at = excluded.joined_at,
        finished_at = excluded.finished_at, left_at = NULL`,
    args: [memberId, bookId, position, s(joinedAt), s(finishedAt)],
  });
}

// The first day of the month `monthOffset` months from now, at noon
// (local time): an instant safely inside that month.
export function inMonth(monthOffset: number, day = 2): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + monthOffset, day, 12);
}

export async function setPickedBy(bookId: string, memberId: string) {
  await db.execute({ sql: "UPDATE books SET picked_by = ? WHERE id = ?", args: [memberId, bookId] });
}

// A book's binding cloth, and its created_at (unix seconds) to order books
// within a month.
export async function setCloth(bookId: string, cloth: string, createdAt?: number) {
  await db.execute({ sql: "UPDATE books SET cloth = ? WHERE id = ?", args: [cloth, bookId] });
  if (createdAt !== undefined)
    await db.execute({ sql: "UPDATE books SET created_at = ? WHERE id = ?", args: [createdAt, bookId] });
}

export async function booksInMonth(month: string): Promise<string[]> {
  const r = await db.execute({ sql: "SELECT id FROM books WHERE month = ?", args: [month] });
  return r.rows.map((row) => String(row.id));
}

export async function setBookMonth(bookId: string, month: string) {
  await db.execute({ sql: "UPDATE books SET month = ? WHERE id = ?", args: [month, bookId] });
}

export async function bookCloth(bookId: string): Promise<string> {
  const r = await db.execute({ sql: "SELECT cloth FROM books WHERE id = ?", args: [bookId] });
  return String(r.rows[0]?.cloth);
}

// Ratings already revealed: `[memberId, score, later]` each.
export async function revealedRatings(bookId: string, scores: [string, number, boolean?][]) {
  for (const [memberId, score, later = false] of scores) {
    await db.execute({
      sql: "INSERT INTO ratings (member_id, book_id, score, later) VALUES (?, ?, ?, ?)",
      args: [memberId, bookId, score, later ? 1 : 0],
    });
  }
  await db.execute({ sql: "UPDATE books SET ratings_revealed_at = unixepoch(), ratings_reveal_cause = 'admin' WHERE id = ?", args: [bookId] });
}

// When a reader joined a book: `now` for a late reader of a past book
// (the fixtures' readers count as joined in its month).
export async function setJoinedAt(memberId: string, bookId: string, at: Date) {
  await db.execute({
    sql: "UPDATE progress SET joined_at = ? WHERE member_id = ? AND book_id = ?",
    args: [Math.floor(at.getTime() / 1000), memberId, bookId],
  });
}

// A blind club rating, written straight into the database.
export async function newRating(memberId: string, bookId: string, score: number) {
  await db.execute({
    sql: "INSERT INTO ratings (member_id, book_id, score) VALUES (?, ?, ?)",
    args: [memberId, bookId, score],
  });
}

export async function revealRatings(bookId: string) {
  await db.execute({ sql: "UPDATE books SET ratings_revealed_at = unixepoch(), ratings_reveal_cause = 'admin' WHERE id = ?", args: [bookId] });
}

// The reader stopped reading the book (left it), at `at` (default: now).
export async function setLeft(memberId: string, bookId: string, at = new Date()) {
  await db.execute({
    sql: "UPDATE progress SET left_at = ? WHERE member_id = ? AND book_id = ?",
    args: [Math.floor(at.getTime() / 1000), memberId, bookId],
  });
}

// When a reader joined a book, as stored.
export async function joinedAt(memberId: string, bookId: string): Promise<Date> {
  const r = await db.execute({
    sql: "SELECT joined_at FROM progress WHERE member_id = ? AND book_id = ?",
    args: [memberId, bookId],
  });
  return new Date(Number(r.rows[0].joined_at) * 1000);
}

// A vote that ended a week ago: confirmed with `bookId` as its winner, or,
// with null, one nobody suggested a book for.
export async function newPastVote(month: string, bookId: string | null): Promise<string> {
  const id = randomUUID();
  const weekAgo = Math.floor(Date.now() / 1000) - 7 * 24 * 3600;
  await db.execute({
    sql: "INSERT INTO votes (id, month, suggest_until, vote_until, book_id, confirmed_at) VALUES (?, ?, ?, ?, ?, ?)",
    args: [id, month, weekAgo - 3600, weekAgo, bookId, bookId ? weekAgo : null],
  });
  return id;
}

// Deletes what a spec made, for a spec that runs before the ones that
// expect an empty club (m1 starts with no members and no books).
export async function purge({ members = [], books = [], votes = [] }: { members?: string[]; books?: string[]; votes?: string[] }) {
  const run = async (sql: string, ids: string[]) => {
    if (ids.length) await db.execute({ sql: sql.replace("?", ids.map(() => "?").join(", ")), args: ids });
  };
  await run("DELETE FROM suggestions WHERE vote_id IN (?)", votes);
  await run("DELETE FROM votes WHERE id IN (?)", votes);
  await run("DELETE FROM progress WHERE book_id IN (?)", books);
  // What was written in those books, for specs that write.
  await run("DELETE FROM notes WHERE book_id IN (?)", books);
  await run("DELETE FROM character_takes WHERE character_id IN (SELECT id FROM characters WHERE book_id IN (?))", books);
  await run("DELETE FROM characters WHERE book_id IN (?)", books);
  await run("DELETE FROM tab_visits WHERE book_id IN (?)", books);
  await run("DELETE FROM books WHERE id IN (?)", books);
  await run("DELETE FROM notifications WHERE member_id IN (?)", members);
  await run("DELETE FROM sessions WHERE member_id IN (?)", members);
  await run("DELETE FROM progress WHERE member_id IN (?)", members);
  await run("DELETE FROM members WHERE id IN (?)", members);
}

// When a book's blind ratings were revealed (null: still blind).
export async function revealedAt(bookId: string): Promise<Date | null> {
  const r = await db.execute({ sql: "SELECT ratings_revealed_at FROM books WHERE id = ?", args: [bookId] });
  const at = r.rows[0]?.ratings_revealed_at;
  return at == null ? null : new Date(Number(at) * 1000);
}
