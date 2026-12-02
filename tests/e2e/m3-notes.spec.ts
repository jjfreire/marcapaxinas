// M3: the notes index and each position's own page. Bea is at chapter 87
// of a 100-chapter book, Caio at chapter 5. The index lists only what each
// can see, from their position backwards; a page past your progress looks
// the same whether or not anything is anchored there.

import { randomUUID } from "node:crypto";

import { createClient } from "@libsql/client";
import { expect, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

const db = createClient({ url: "file:./data/e2e.db", timeout: 5000 });
const ready = db.execute("PRAGMA busy_timeout = 5000");

let bookId: string;
let bea: Page;
let caio: Page;
let beaId: string;
let caioId: string;
// Seconds since the epoch, one apart, so conversation order is fixed.
let clock = Math.floor(Date.now() / 1000) - 7200;

async function seedNote(
  memberId: string,
  position: number,
  body: string,
  { parentId, deleted = false, book = bookId }: { parentId?: string; deleted?: boolean; book?: string } = {},
) {
  await ready;
  const id = randomUUID();
  clock += 1;
  await db.execute({
    sql: "INSERT INTO notes (id, book_id, member_id, parent_id, position, body, created_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    args: [id, book, memberId, parentId ?? null, position, deleted ? null : body, clock, deleted ? clock : null],
  });
  return id;
}

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  bookId = await newBook("Os cen capítulos", 100);
  const b = await newMember(browser, "Bea", { avatar: "🦊" });
  const c = await newMember(browser, "Caio", { avatar: "🐌" });
  [beaId, caioId] = [b.id, c.id];
  await setProgress(beaId, bookId, 87);
  await setProgress(caioId, bookId, 5);
  [bea, caio] = [b.page, c.page];

  const early = await seedNote(caioId, 3, "Que comezo tan lento");
  await seedNote(beaId, 10, "Paciencia, mellora", { parentId: early });
  await seedNote(beaId, 3, "O faro do capítulo 3");
  await seedNote(beaId, 40, "O irmán desaparece aquí");
  await seedNote(beaId, 87, "Xa sei quen foi");
  await seedNote(beaId, 90, "O final é inesperado");
  // Deleted, with nothing under it: it goes from the index too.
  await seedNote(beaId, 60, "", { deleted: true });
  for (let i = 1; i <= 25; i++) await seedNote(beaId, 50, `Nota número ${String(i).padStart(2, "0")}`);
});

const url = (path = "") => `/es/books/${bookId}${path}`;
const rows = (page: Page) => page.getByRole("navigation", { name: "Notas por punto del libro" }).getByRole("link");

test("the index goes from your position backwards, with counts", async () => {
  await bea.goto(url());
  await expect(rows(bea)).toHaveText([
    /^cap\. 87\s*1 nota\s*→$/,
    /^cap\. 50\s*25 notas\s*→$/,
    /^cap\. 40\s*1 nota\s*→$/,
    // Caio's, and Bea never opened the tab: new to her (M5).
    /^cap\. 3\s*Novedad\s*2 notas, 1 respuesta\s*→$/,
  ]);
  // The ahead marker sits on top, above your position.
  const marker = bea.getByText("Hay 1 nota más adelante: la verás cuando llegues.");
  await expect(marker).toBeVisible();
  const [markerBox, firstRow] = await Promise.all([marker.boundingBox(), rows(bea).first().boundingBox()]);
  expect(markerBox!.y).toBeLessThan(firstRow!.y);
  await expect(bea.getByText("O final é inesperado")).toHaveCount(0);

  await rows(bea).filter({ hasText: "cap. 3" }).click();
  await expect(bea).toHaveURL(new RegExp(`/notes/3$`));
  await expect(bea.locator("article")).toHaveText([/Que comezo tan lento[^]*Paciencia, mellora/, /O faro do capítulo 3/]);
});

test("a member who is behind sees only what they reached", async () => {
  await caio.goto(url());
  // Bea's note there is new to Caio, who never opened the tab (M5).
  await expect(rows(caio)).toHaveText([/^cap\. 3\s*Novedad\s*2 notas\s*→$/]);
  await expect(caio.getByText("Hay 28 notas más adelante: las verás cuando llegues.")).toBeVisible();
  for (const hidden of ["cap. 40", "cap. 50", "cap. 87", "cap. 90", "Paciencia", "irmán", "quen foi"]) {
    // Not the progress control's options ("cap. 40" is a position to pick,
    // not content).
    await expect(caio.getByText(hidden).and(caio.locator(":not(option)"))).toHaveCount(0);
  }

  // On the note at chapter 3, the reply at 10 is counted, never shown.
  await caio.goto(url("/notes/3"));
  await expect(caio.getByText("1 respuesta más adelante")).toBeVisible();
  await expect(caio.getByText("Paciencia, mellora")).toHaveCount(0);
  // No link points past where you are.
  await expect(caio.getByRole("link", { name: /Siguiente/ })).toHaveCount(0);
});

test("a page past your progress is the same with or without notes", async () => {
  const normalized = async (position: number) => {
    const response = await caio.goto(url(`/notes/${position}`));
    expect(response?.status()).toBe(200);
    const html = await caio.locator("main").innerHTML();
    // Without the progress control: its options are positions to pick,
    // and which one is selected is the viewer's own progress.
    return html.replace(/<select[^]*?<\/select>/, "").replaceAll(`cap. ${position}`, "cap. N");
  };
  // 40 has a note, 41 has nothing; 60 holds a deleted note.
  const withNotes = await normalized(40);
  expect(withNotes).toContain("Aún no has llegado");
  expect(withNotes).not.toContain("irmán");
  expect(await normalized(41)).toBe(withNotes);
  expect(await normalized(60)).toBe(withNotes);
});

test("a position shows 20 notes, then the rest with “show more”", async () => {
  await bea.goto(url("/notes/50"));
  await expect(bea.locator("article")).toHaveCount(20);
  await expect(bea.locator("article").first()).toContainText("Nota número 01");
  await expect(bea.locator("article").last()).toContainText("Nota número 20");
  await expect(bea.getByRole("status").filter({ hasText: "notas" })).toHaveText("20 de 25 notas");
  // Under the heading and at the end.
  await expect(bea.getByRole("navigation", { name: "Puntos del libro con notas" })).toHaveCount(2);
  await expect(bea.getByRole("link", { name: "Anterior: cap. 40" })).toHaveCount(2);
  await expect(bea.getByRole("link", { name: "Siguiente: cap. 87" })).toHaveCount(2);
  // Under the heading, top-level notes don't repeat the position.
  await expect(bea.locator("article").first().locator("p").first()).not.toContainText("cap.");

  await bea.getByRole("link", { name: "Ver más notas" }).click();
  await expect(bea).toHaveURL(/\?n=40#t21$/);
  await expect(bea.locator("article")).toHaveCount(25);
  // Focus lands on the first new note, and the count is announced.
  await expect(bea.locator("#t21")).toBeFocused();
  await expect(bea.locator("#t21")).toContainText("Nota número 21");
  await expect(bea.getByRole("status").filter({ hasText: "notas" })).toHaveText("25 de 25 notas");
  await expect(bea.locator("article").last()).toContainText("Nota número 25");
  await expect(bea.getByRole("link", { name: "Ver más notas" })).toHaveCount(0);
});

test("reply and write from a position's page", async () => {
  await bea.goto(url("/notes/87"));
  const note = bea.locator("article").filter({ hasText: "Xa sei quen foi" });
  await note.locator("summary", { hasText: "Responder" }).click();
  await expect(note.locator('select[name="position"] option')).toHaveText(["cap. 87 (hasta donde has leído)"]);
  await note.getByLabel("Tu respuesta").fill("Eu tamén o vin vir");
  await note.getByRole("button", { name: "Publicar respuesta" }).click();
  await expect(note.getByText("Eu tamén o vin vir").filter({ visible: true })).toBeVisible();

  // Replies keep their position in the byline.
  await expect(note.locator("li").filter({ hasText: "Eu tamén o vin vir" }).getByText(/cap\. 87/)).toBeVisible();

  // A new note there is anchored at that position by default.
  await bea.goto(url("/notes/40"));
  await expect(bea.locator("#note-position")).toHaveValue("40");
  await bea.getByRole("button", { name: "Escribir una nota" }).click();
  await bea.getByLabel("Nueva nota").fill("Volvín a lelo");
  await bea.getByRole("button", { name: "Publicar nota" }).click();
  await expect(bea.getByLabel("Nueva nota")).toHaveValue("");
  await expect(bea.locator("article").filter({ hasText: "Volvín a lelo" })).toBeVisible();

  await bea.goto(url());
  await expect(rows(bea).filter({ hasText: "cap. 87" })).toHaveText(/1 nota, 1 respuesta\s*→$/);
  await expect(rows(bea).filter({ hasText: "cap. 40" })).toHaveText(/2 notas/);

  // Caio never sees it, and nothing in his index moves but the count ahead.
  await caio.goto(url());
  await expect(rows(caio)).toHaveCount(1);
  await expect(caio.getByText("Hay 29 notas más adelante: las verás cuando llegues.")).toBeVisible();
});

test("a deleted note whose replies are all ahead doesn't show", async () => {
  const other = await newBook("Libro con borrados", 30);
  await setProgress(beaId, other, 20);
  await setProgress(caioId, other, 5);
  await seedNote(beaId, 1, "Abre cunha tormenta", { book: other });
  const gone = await seedNote(beaId, 3, "", { book: other, deleted: true });
  await seedNote(beaId, 15, "Isto pasa moito despois", { book: other, parentId: gone });
  await seedNote(beaId, 4, "A carta chega tarde", { book: other });

  // Caio, at 5, has nothing to read at 3: no row, no link to it.
  await caio.goto(`/es/books/${other}`);
  await expect(rows(caio)).toHaveText([/^cap\. 4/, /^cap\. 1/]);
  await caio.goto(`/es/books/${other}/notes/1`);
  await expect(caio.getByRole("link", { name: "Siguiente: cap. 4" })).toHaveCount(2);
  await caio.goto(`/es/books/${other}/notes/4`);
  await expect(caio.getByRole("link", { name: "Anterior: cap. 1" })).toHaveCount(2);
  await expect(caio.getByRole("link", { name: /cap\. 3/ })).toHaveCount(0);

  // Bea, at 20, sees the placeholder with its reply.
  await bea.goto(`/es/books/${other}`);
  await expect(rows(bea).filter({ hasText: "cap. 3" })).toHaveText(/1 nota, 1 respuesta\s*→$/);
  await bea.goto(`/es/books/${other}/notes/3`);
  await expect(bea.locator("article")).toHaveText([/Nota eliminada[^]*Isto pasa moito despois/]);
});
