// M3: home. My unfinished books from any month stay on home until I
// finish them; this month's books I don't read wait below with "Me
// apunto"; each book's progress is a timeline of its readers.

import { expect, type Locator, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let lastMonth: string;
let olalla: Page;

const card = (page: Page, title: string): Locator =>
  page.locator("article").filter({ has: page.getByRole("heading", { name: title }) });

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  lastMonth = await newBook("A esmorga", 10, { monthOffset: -1 });
  const thisMonth = await newBook("Sempre en Galiza", 30);
  const o = await newMember(browser, "Olalla", { avatar: "🦉" });
  const r = await newMember(browser, "Roi", { avatar: "🐙" });
  await newMember(browser, "Sabela", { avatar: "🐝" });
  await setProgress(o.id, lastMonth, 6);
  await setProgress(r.id, lastMonth, 10);
  await setProgress(r.id, thisMonth, 3);
  olalla = o.page;
});

test("last month's unfinished book stays on home, with a timeline of its readers", async () => {
  await olalla.goto("/es");
  const reading = olalla.locator("section").filter({ has: olalla.getByRole("heading", { name: "Mis lecturas" }) });
  const book = card(olalla, "A esmorga");
  await expect(reading).toContainText("A esmorga");
  // Only readers are on the timeline: Sabela reads nothing.
  await expect(book.getByRole("img", { name: "Por dónde vamos: Olalla (tú), cap. 6; Roi, Terminado" })).toBeVisible();
  await expect(book.getByText("TÚ", { exact: true })).toBeVisible();
});

test("this month's book I don't read offers 'Me apunto'; joining moves it to my readings", async () => {
  const join = card(olalla, "Sempre en Galiza");
  await expect(join).toContainText("1 lector");
  await expect(join.getByLabel("Llevo leído hasta…")).toHaveCount(0);
  await join.getByRole("button", { name: "Me apunto" }).click();

  const reading = olalla.locator("section").filter({ has: olalla.getByRole("heading", { name: "Mis lecturas" }) });
  await expect(reading.getByRole("heading", { name: "Sempre en Galiza" })).toBeVisible();
  const book = card(olalla, "Sempre en Galiza");
  await expect(book.getByRole("button", { name: "Me apunto" })).toHaveCount(0);
  await expect(book.getByRole("img", { name: "Por dónde vamos: Olalla (tú), Sin empezar; Roi, cap. 3" })).toBeVisible();
});

test("finishing a book takes it off home", async () => {
  const book = card(olalla, "A esmorga");
  await book.getByLabel("Llevo leído hasta…").selectOption("10");
  await book.getByRole("button", { name: "Guardar" }).click();
  await expect(olalla.getByRole("heading", { name: "A esmorga" })).toHaveCount(0);
  await expect(card(olalla, "Sempre en Galiza")).toBeVisible();

  // Still on the Books screen.
  await olalla.getByRole("link", { name: "Libros", exact: true }).click();
  await expect(olalla.getByText("A esmorga")).toBeVisible();
});
