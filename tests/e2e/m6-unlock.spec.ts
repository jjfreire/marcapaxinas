// The unlock notice (M6): moving my progress forward past what others
// wrote says how much it unlocked and where, with a link to it. Counts
// only; nothing when moving back, and never for my own writing.

import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  ensureClub,
  newBook,
  deleteNote,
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
let dani: Page;
let bookId: string;

const title = "O lapis do carpinteiro";
const card = (page: Page): Locator =>
  page.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
// The live region holds only the sentence; the card has the link and
// the close button.
const notice = (page: Page) => page.getByRole("status").filter({ hasText: /Has desbloqueado/ });
const noticeCard = (page: Page) => page.locator("[data-unlock-card]");

test.beforeAll(async ({ browser }) => {
  await ensureClub();
  bookId = await newBook(title, 10);
  const a = await newMember(browser, "Antía", { avatar: "🦉" });
  const b = await newMember(browser, "Bea", { avatar: "🐺" });
  const c = await newMember(browser, "Caio", { avatar: "🐌" });
  const d = await newMember(browser, "Dani", { avatar: "🦔" });
  [bea, dani] = [b.page, d.page];
  await setProgress(a.id, bookId, 10);
  await setProgress(b.id, bookId, 2);
  await setProgress(c.id, bookId, 10);
  await setProgress(d.id, bookId, 2);

  // Already visible to Bea: never counted.
  await newNote(bookId, a.id, 2, "Xa o vin");
  // Unlocked by moving from cap. 2 to cap. 5: two notes, a reply (under
  // its note's chapter) and a quote.
  const first = await newNote(bookId, a.id, 3, "O pintor do cárcere");
  await newReply(bookId, c.id, first, 4, "E o lapis que pasa de man en man");
  await newNote(bookId, a.id, 5, "Herbal e o doutor");
  await newQuote(bookId, c.id, 4, "Un lapis é unha forma de liberdade");
  // Bea's own note there doesn't count, nor one its author deleted.
  await newNote(bookId, b.id, 4, "Unha nota miña");
  await deleteNote(await newNote(bookId, a.id, 4, "Mellor non"));
  // Past cap. 5, for the move to the end: a note, a character with a
  // take, and a final reflection.
  await newNote(bookId, a.id, 8, "A fuxida");
  const herbal = await newCharacter(bookId, a.id, "Herbal", 7);
  await newTake(herbal, c.id, 9, "Ao final dáme pena");
  await newReflection(bookId, c.id, "Un libro sobre a memoria");
});

test("moving forward from home says what it unlocked, and where, with a link to it", async () => {
  await bea.setViewportSize({ width: 390, height: 640 });
  await bea.goto("/es");
  const save = card(bea).getByRole("button", { name: "Guardar" });
  await card(bea).getByLabel("¿Qué capítulo terminaste?").selectOption("5");
  // With the form low on the screen, where the card goes.
  await save.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight + 80));
  await save.click();
  // Announced politely: only the sentence is in the status region.
  await expect(notice(bea)).toHaveText("Has desbloqueado 2 notas, 1 respuesta y 1 cita en los caps. 3–5.");
  await expect(noticeCard(bea)).toBeVisible();
  // It covers neither the bottom navigation nor the form that saved, nor
  // the rest of its book card, the way to the conversation included.
  // Measured on each try: the card slides in.
  await expect
    .poll(async () => {
      const [nav, box, saved, talk] = await Promise.all([
        bea.getByRole("navigation", { name: "Principal" }).boundingBox(),
        noticeCard(bea).boundingBox(),
        save.boundingBox(),
        card(bea).getByRole("link", { name: "Ir a la conversación" }).boundingBox(),
      ]);
      return {
        aboveNav: box!.y + box!.height <= nav!.y,
        belowForm: saved!.y + saved!.height <= box!.y,
        belowTalk: talk!.y + talk!.height <= box!.y,
      };
    })
    .toEqual({ aboveNav: true, belowForm: true, belowTalk: true });

  await noticeCard(bea).getByRole("link", { name: "Ver notas" }).click();
  await expect(bea).toHaveURL(new RegExp(`/es/books/${bookId}$`));
  await expect(bea.getByRole("heading", { level: 1, name: title })).toBeVisible();
  // Gone once you follow it.
  await expect(notice(bea)).toBeHidden();
});

test("it can be closed, and moving back shows nothing", async () => {
  const change = bea.getByRole("button", { name: "Cambiar", exact: true });
  await change.click();
  await bea.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("1");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(bea.getByText("Has leído hasta el cap. 1")).toBeVisible();
  await expect(notice(bea)).toBeHidden();

  // Forward again: what was hidden again is unlocked again (from cap. 2:
  // the note there too). Closing it takes it away.
  await bea.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("3");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(notice(bea)).toContainText("Has desbloqueado 2 notas en los caps. 2–3.");
  await noticeCard(bea).getByRole("button", { name: "Cerrar aviso" }).click();
  await expect(notice(bea)).toBeHidden();
});

test("it goes away by itself after a few seconds", async () => {
  await bea.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("5");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  // From cap. 3: the reply (under its cap. 3 note), the quote and the
  // cap. 5 note; never Bea's own cap. 4 note.
  await expect(notice(bea)).toContainText("Has desbloqueado 1 nota, 1 respuesta y 1 cita en los caps. 3–5.");
  await bea.mouse.move(0, 0);
  await expect(notice(bea)).toBeHidden({ timeout: 12_000 });
});

test("reaching the end counts the final reflections too", async () => {
  await bea.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("10");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(notice(bea)).toContainText(
    "Has desbloqueado 1 nota, 1 personaje, 1 opinión y 1 reflexión final en los caps. 7–10.",
  );
  // Notes and the reflection (2) tie with the character and its take (2):
  // the Notes tab goes first.
  await expect(noticeCard(bea).getByRole("link", { name: "Ver notas" })).toHaveAttribute("href", `/es/books/${bookId}`);
  // Counts only: none of what was unlocked is in the notice.
  await expect(noticeCard(bea)).not.toContainText("memoria");
});

test("the link goes to the tab that holds the most", async () => {
  await bea.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("6");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(bea.getByText("Has leído hasta el cap. 6")).toBeVisible();
  await expect(notice(bea)).toBeHidden();
  // From cap. 6 to 9: the character and its take (2) against one note.
  await bea.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("9");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(notice(bea)).toContainText("Has desbloqueado 1 nota, 1 personaje y 1 opinión en los caps. 7–9.");
  await noticeCard(bea).getByRole("link", { name: "Ver personajes" }).click();
  await expect(bea).toHaveURL(new RegExp(`/es/books/${bookId}/characters$`));
  await expect(bea.getByRole("link", { name: /Herbal/ })).toBeVisible();
});

test("saved from the keyboard, it stays until closed", async () => {
  await bea.goto(`/es/books/${bookId}`);
  await bea.getByRole("button", { name: "Cambiar", exact: true }).click();
  await bea.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("6");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(bea.getByText("Has leído hasta el cap. 6")).toBeVisible();
  await bea.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("9");
  await bea.getByRole("button", { name: "Guardar" }).filter({ visible: true }).focus();
  await bea.keyboard.press("Enter");
  await expect(notice(bea)).toContainText("Has desbloqueado");
  // Well past the 8 seconds it waits otherwise.
  await bea.waitForTimeout(9_000);
  await expect(noticeCard(bea)).toBeVisible();
  await noticeCard(bea).getByRole("link", { name: "Ver personajes" }).focus();
  await bea.keyboard.press("Tab");
  await expect(noticeCard(bea).getByRole("button", { name: "Cerrar aviso" })).toBeFocused();
  await bea.keyboard.press("Enter");
  await expect(notice(bea)).toBeHidden();
});

test("someone who had seen it all with spoilers gets no notice", async () => {
  // Home open as a reader; in another tab, Dani stops reading the book
  // and chooses to see all of it. The stale home form then saves.
  await dani.goto("/es");
  const other = await dani.context().newPage();
  // Leave, until a fresh render shows Dani as a non-reader. A click before
  // the page hydrates is a plain form post, which a navigation right after
  // would cancel: so each try loads the page, leaves if still reading, and
  // waits for the result on that same page (leaving twice is harmless).
  const notReading = other.getByRole("heading", { name: "No estás leyendo este libro" });
  await expect(async () => {
    await other.goto(`/es/books/${bookId}`);
    await expect(other.getByRole("heading", { level: 1, name: title })).toBeVisible();
    const leave = other.getByRole("button", { name: "Dejar de leerlo" });
    if (await leave.isVisible()) await leave.click();
    await expect(notReading).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await other.getByText("Ver todo, con spoilers").filter({ visible: true }).click();
  await other.getByRole("button", { name: "Sí, enséñamelo todo" }).filter({ visible: true }).click();
  await expect(other.getByText("Estás viendo todo el libro, con spoilers.")).toBeVisible();

  await card(dani).getByLabel("¿Qué capítulo terminaste?").selectOption("9");
  await card(dani).getByRole("button", { name: "Guardar" }).click();
  // Saved (back as a reader, at cap. 9), and nothing announced.
  await expect(card(dani).getByRole("img", { name: /Dani \(tú\), leído hasta el cap\. 9/ })).toBeVisible();
  await expect(notice(dani)).toBeHidden();
  await expect(noticeCard(dani)).toBeHidden();
});
