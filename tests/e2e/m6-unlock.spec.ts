// The unlock notice (M6): moving my progress forward past what others
// wrote says how much it unlocked and where, with a link to it. Counts
// only; nothing when moving back, and never for my own writing.

import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  ensureClub,
  newBook,
  newCharacter,
  newMember,
  newNote,
  newQuote,
  newReflection,
  newReply,
  newTake,
  setProgress,
} from "./fixtures";

test.describe.configure({ mode: "serial" });

let bea: Page;
let bookId: string;

const title = "O lapis do carpinteiro";
const card = (page: Page): Locator =>
  page.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
const notice = (page: Page) => page.getByRole("status").filter({ hasText: /Has desbloqueado/ });

test.beforeAll(async ({ browser }) => {
  await ensureClub();
  bookId = await newBook(title, 10);
  const a = await newMember(browser, "Antía", { avatar: "🦉" });
  const b = await newMember(browser, "Bea", { avatar: "🐺" });
  const c = await newMember(browser, "Caio", { avatar: "🐌" });
  bea = b.page;
  await setProgress(a.id, bookId, 10);
  await setProgress(b.id, bookId, 2);
  await setProgress(c.id, bookId, 10);

  // Already visible to Bea: never counted.
  await newNote(bookId, a.id, 2, "Xa o vin");
  // Unlocked by moving from cap. 2 to cap. 5: two notes, a reply (under
  // its note's chapter) and a quote.
  const first = await newNote(bookId, a.id, 3, "O pintor do cárcere");
  await newReply(bookId, c.id, first, 4, "E o lapis que pasa de man en man");
  await newNote(bookId, a.id, 5, "Herbal e o doutor");
  await newQuote(bookId, c.id, 4, "Un lapis é unha forma de liberdade");
  // Bea's own note there doesn't count.
  await newNote(bookId, b.id, 4, "Unha nota miña");
  // Past cap. 5, for the move to the end: a note, a character with a
  // take, and a final reflection.
  await newNote(bookId, a.id, 8, "A fuxida");
  const herbal = await newCharacter(bookId, a.id, "Herbal", 7);
  await newTake(herbal, c.id, 9, "Ao final dáme pena");
  await newReflection(bookId, c.id, "Un libro sobre a memoria");
});

test("moving forward from home says what it unlocked, and where, with a link to it", async () => {
  await bea.goto("/es");
  await card(bea).getByLabel("Llevo leído hasta…").selectOption("5");
  await card(bea).getByRole("button", { name: "Guardar" }).click();
  // Announced politely: it sits in a status region.
  await expect(notice(bea)).toContainText("Has desbloqueado 2 notas, 1 respuesta y 1 cita en los cap. 3–5.");
  // It doesn't cover the bottom navigation.
  const nav = await bea.getByRole("navigation", { name: "Principal" }).boundingBox();
  const box = await notice(bea).locator("> div").boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(nav!.y);

  await notice(bea).getByRole("link", { name: "Ver notas" }).click();
  await expect(bea).toHaveURL(new RegExp(`/es/books/${bookId}$`));
  await expect(bea.getByRole("heading", { level: 1, name: title })).toBeVisible();
  // Gone once you follow it.
  await expect(bea.getByText(/Has desbloqueado/)).toBeHidden();
});

test("it can be closed, and moving back shows nothing", async () => {
  const change = bea.getByRole("button", { name: "Cambiar", exact: true });
  await change.click();
  await bea.getByLabel("Llevo leído hasta…").filter({ visible: true }).selectOption("1");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(bea.getByText("Vas por: cap. 1")).toBeVisible();
  await expect(bea.getByText(/Has desbloqueado/)).toBeHidden();

  // Forward again: what was hidden again is unlocked again (from cap. 2:
  // the note there too). Closing it takes it away.
  await bea.getByLabel("Llevo leído hasta…").filter({ visible: true }).selectOption("3");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(notice(bea)).toContainText("Has desbloqueado 2 notas en los cap. 2–3.");
  await notice(bea).getByRole("button", { name: "Cerrar aviso" }).click();
  await expect(bea.getByText(/Has desbloqueado/)).toBeHidden();
});

test("it goes away by itself after a few seconds", async () => {
  await bea.getByLabel("Llevo leído hasta…").filter({ visible: true }).selectOption("5");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  // From cap. 3: the reply (under its cap. 3 note), the quote and the
  // cap. 5 note; never Bea's own cap. 4 note.
  await expect(notice(bea)).toContainText("Has desbloqueado 1 nota, 1 respuesta y 1 cita en los cap. 3–5.");
  await bea.mouse.move(0, 0);
  await expect(bea.getByText(/Has desbloqueado/)).toBeHidden({ timeout: 12_000 });
});

test("reaching the end counts the final reflections too", async () => {
  await bea.getByLabel("Llevo leído hasta…").filter({ visible: true }).selectOption("10");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(notice(bea)).toContainText(
    "Has desbloqueado 1 nota, 1 personaje, 1 opinión y 1 reflexión final en los cap. 7–10.",
  );
  // Notes and the reflection (2) tie with the character and its take (2):
  // the Notes tab goes first.
  await expect(notice(bea).getByRole("link", { name: "Ver notas" })).toHaveAttribute("href", `/es/books/${bookId}`);
  // Counts only: none of what was unlocked is in the notice.
  await expect(notice(bea)).not.toContainText("memoria");
});

test("the link goes to the tab that holds the most", async () => {
  await bea.getByLabel("Llevo leído hasta…").filter({ visible: true }).selectOption("6");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(bea.getByText("Vas por: cap. 6")).toBeVisible();
  await expect(bea.getByText(/Has desbloqueado/)).toBeHidden();
  // From cap. 6 to 9: the character and its take (2) against one note.
  await bea.getByLabel("Llevo leído hasta…").filter({ visible: true }).selectOption("9");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(notice(bea)).toContainText("Has desbloqueado 1 nota, 1 personaje y 1 opinión en los cap. 7–9.");
  await notice(bea).getByRole("link", { name: "Ver personajes" }).click();
  await expect(bea).toHaveURL(new RegExp(`/es/books/${bookId}/characters$`));
  await expect(bea.getByRole("link", { name: /Herbal/ })).toBeVisible();
});
