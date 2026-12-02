// M5: "new" marks. What others wrote in a book's tab since my last visit
// there is marked new, and the book's home card says how many, always
// only up to my progress: something ahead of me is never news.

import { expect, type Locator, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, newNote, newQuote, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let iago: Page;
let iagoId: string;
let lua: string;
let bookId: string;

const card = (page: Page, title: string): Locator =>
  page.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  bookId = await newBook("Arraianos", 20);
  const i = await newMember(browser, "Iago", { avatar: "🦉" });
  const l = await newMember(browser, "Lúa", { avatar: "🐝" });
  [iago, iagoId, lua] = [i.page, i.id, l.id];
  await setProgress(iagoId, bookId, 5);
  await setProgress(lua, bookId, 12);
});

test("after a visit, only what others wrote up to my progress is news, on home and in the book", async () => {
  // A first visit to each tab sets the baseline.
  for (const tab of ["", "/characters", "/quotes"]) {
    await iago.goto(`/es/books/${bookId}${tab}`);
    await expect(iago.getByRole("heading", { level: 1, name: "Arraianos" })).toBeVisible();
  }
  await iago.waitForTimeout(1100); // timestamps are in seconds

  await newNote(bookId, lua, 3, "Que paisaxe a da raia");
  await newNote(bookId, lua, 9, "O que pasa no capítulo nove");
  await newQuote(bookId, lua, 2, "A raia non separa, xunta");
  await newNote(bookId, iagoId, 4, "A miña propia nota");

  // Home: Lúa's note at 3 and her quote at 2. Not the note at 9 (ahead of
  // me), not my own.
  await iago.goto("/es");
  await expect(card(iago, "Arraianos").getByText("2 novedades")).toBeVisible();

  // The book: the Quotes tab has a dot; the notes index marks cap. 3.
  await card(iago, "Arraianos").getByRole("link", { name: "Ir a la conversación" }).click();
  await expect(iago.getByRole("link", { name: "Citas (con novedades)" })).toBeVisible();
  await expect(iago.getByRole("link", { name: "Personajes", exact: true })).toBeVisible();
  const row3 = iago.getByRole("link", { name: /cap\. 3/ });
  await expect(row3).toContainText("Novedad");
  await expect(iago.getByRole("link", { name: /cap\. 4/ })).not.toContainText("Novedad");
  // The whole document, hidden pages Next keeps mounted included.
  expect(await iago.content()).not.toContain("capítulo nove");

  // Into the chapter (same sitting): still marked there.
  await row3.click();
  await expect(iago.locator("article").filter({ hasText: "Que paisaxe a da raia" })).toContainText("Novedad");

  // Quotes: marked; then home no longer counts what I've seen.
  // The visit is recorded by a Server Action once the page shows.
  const seen = iago.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/quotes") && !!r.request().headers()["next-action"],
  );
  await iago.getByRole("link", { name: /^Citas/ }).click();
  await expect(iago.getByText("A raia non separa, xunta")).toBeVisible();
  await expect(iago.getByText("Novedad").filter({ visible: true }).first()).toBeVisible();
  await seen;
  await iago.goto("/es");
  await expect(card(iago, "Arraianos").getByText(/novedad/)).toHaveCount(0);
});
