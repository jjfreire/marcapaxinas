// M3: home. My unfinished books from any month stay on home until I
// finish them; this month's books I don't read wait below with "Me
// apunto"; each book's progress is a timeline of its readers.

import { expect, type Locator, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let lastMonth: string;
let olalla: Page;
let olallaId: string;

const card = (page: Page, title: string): Locator =>
  page.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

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
  olallaId = o.id;
});

test("last month's unfinished book stays on home, with a timeline of its readers", async () => {
  await olalla.goto("/es");
  const reading = olalla.locator("section").filter({ has: olalla.getByRole("heading", { name: "Mis lecturas" }) });
  const book = card(olalla, "A esmorga");
  await expect(reading).toContainText("A esmorga");
  // Only readers are on the timeline: Sabela reads nothing.
  await expect(book.getByRole("img", { name: "Hasta dónde ha leído cada lector: Olalla (tú), leído hasta el cap. 6; Roi, terminado" })).toBeVisible();
  await expect(book.getByText("TÚ", { exact: true })).toBeVisible();
});

test("section headings show their count and stay at the top while scrolling", async () => {
  const reading = olalla.getByRole("region", { name: "Mis lecturas (1)" });
  // Other specs add books this month too, so only the shape of the count
  // is known here.
  const join = olalla.getByRole("region", { name: /^Libros de este mes \(\d+\)$/ });
  await expect(reading.getByRole("heading", { level: 2, name: "Mis lecturas (1)" })).toBeVisible();
  await expect(reading.getByRole("heading", { name: "A esmorga" })).toBeVisible();
  // The book to join is in its own section, on a dashed card.
  const joinCard = join.locator("article").filter({ hasText: "Sempre en Galiza" });
  await expect(joinCard.getByRole("button", { name: "Me apunto" })).toBeVisible();
  await expect(joinCard).toHaveCSS("border-top-style", "dashed");
  await expect(reading.locator("article").first()).toHaveCSS("border-top-style", "solid");
  await expect(join.getByRole("heading", { level: 2 })).toHaveCSS("position", "sticky");
});

test("this month's book I don't read offers 'Me apunto'; joining moves it to my readings", async () => {
  const join = card(olalla, "Sempre en Galiza");
  await expect(join).toContainText("1 lector");
  await expect(join.getByLabel("¿Qué capítulo terminaste?")).toHaveCount(0);
  await join.getByRole("button", { name: "Me apunto" }).click();

  const reading = olalla.locator("section").filter({ has: olalla.getByRole("heading", { name: "Mis lecturas" }) });
  await expect(reading.getByRole("heading", { name: "Sempre en Galiza" })).toBeVisible();
  const book = card(olalla, "Sempre en Galiza");
  await expect(book.getByRole("button", { name: "Me apunto" })).toHaveCount(0);
  await expect(book.getByRole("img", { name: "Hasta dónde ha leído cada lector: Olalla (tú), sin empezar; Roi, leído hasta el cap. 3" })).toBeVisible();
});

test("a crowded chapter stacks three rows of seals, then '+N'; the label still lists everyone", async ({ browser }) => {
  const crowded = await newBook("Cantares gallegos", 10);
  const names = ["Antía", "Bieito", "Celso", "Dores", "Elvira"];
  const others = await Promise.all(names.map((n) => newMember(browser, n)));
  await setProgress(olallaId, crowded, 5);
  for (const o of others) await setProgress(o.id, crowded, 5);

  await olalla.goto("/es");
  const timeline = card(olalla, "Cantares gallegos").getByRole("img");
  await expect(timeline).toHaveAccessibleName(
    "Hasta dónde ha leído cada lector: Antía, leído hasta el cap. 5; Bieito, leído hasta el cap. 5; Celso, leído hasta el cap. 5; Dores, leído hasta el cap. 5; Elvira, leído hasta el cap. 5; Olalla (tú), leído hasta el cap. 5",
  );
  // Overflow (> 3 readers): mine on the line and one "+5" seal above it
  // instead of picking one arbitrary other initial.
  await expect(timeline.getByText("+5", { exact: true })).toBeVisible();
  await expect(timeline.getByText("A", { exact: true })).toHaveCount(0);
  await expect(timeline.getByText("B", { exact: true })).toHaveCount(0);
  await expect(timeline.getByText("TÚ", { exact: true })).toBeVisible();

  // Tapping the inline readers disclosure reveals everyone by position,
  // including people who were collapsed into "+5".
  const bookCard = card(olalla, "Cantares gallegos");
  const show = bookCard.getByRole("button", { name: "Ver los 6 lectores" });
  await expect(show).toHaveAttribute("aria-expanded", "false");
  await show.click();
  const hide = bookCard.getByRole("button", { name: "Ocultar lectores" });
  await expect(hide).toHaveAttribute("aria-expanded", "true");
  await expect(bookCard.getByText("Bieito")).toBeVisible();
  await expect(bookCard.getByText("Elvira")).toBeVisible();
  await hide.click();
  await expect(bookCard.getByText("Bieito")).toBeHidden();
});

test("finishing a book takes it off home", async () => {
  const book = card(olalla, "A esmorga");
  await book.getByLabel("¿Qué capítulo terminaste?").selectOption("10");
  await book.getByRole("button", { name: "Guardar" }).click();
  await expect(olalla.getByRole("heading", { name: "A esmorga" })).toHaveCount(0);
  await expect(card(olalla, "Sempre en Galiza")).toBeVisible();

  // Still on the Books screen, on my shelf (M6: as a spine).
  await olalla.getByRole("link", { name: "Libros", exact: true }).click();
  await expect(olalla.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Míos", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(olalla.getByRole("button", { name: /^A esmorga,/ })).toBeVisible();
});

test("a book marked finished by mistake goes back from its page, and onto home again", async () => {
  // Last month's book, finished, no meetup: home no longer shows it, so
  // its own page is where progress changes.
  await olalla.getByRole("button", { name: /^A esmorga,/ }).click();
  await olalla.getByRole("article", { name: "A esmorga" }).getByRole("link", { name: "Ir a la conversación" }).click();
  await expect(olalla.getByRole("heading", { level: 1, name: "A esmorga" })).toBeVisible();
  const change = olalla.getByRole("button", { name: "Cambiar", exact: true });
  await expect(change).toHaveAttribute("aria-expanded", "false");
  await change.click();
  await expect(change).toHaveAttribute("aria-expanded", "true");
  // Only the visible one: Next keeps home (with its own progress
  // controls) mounted but hidden.
  await olalla.getByLabel("¿Qué capítulo terminaste?").filter({ visible: true }).selectOption("9");
  await olalla.getByRole("button", { name: "Guardar" }).filter({ visible: true }).click();
  await expect(olalla.getByText("Has leído hasta el cap. 9")).toBeVisible();

  await olalla.getByRole("link", { name: "Inicio" }).click();
  await expect(card(olalla, "A esmorga").getByLabel("¿Qué capítulo terminaste?")).toHaveValue("9");

  // And finished again, as the next tests expect.
  await card(olalla, "A esmorga").getByLabel("¿Qué capítulo terminaste?").selectOption("10");
  await card(olalla, "A esmorga").getByRole("button", { name: "Guardar" }).click();
  await expect(olalla.getByRole("heading", { name: "A esmorga" })).toBeHidden();
});

test("a book finished before its meetup stays on home until the meetup", async () => {
  // This month's book has no meetup: it stays until the month is over.
  await olalla.goto("/es");
  const book = card(olalla, "Sempre en Galiza");
  await book.getByLabel("¿Qué capítulo terminaste?").selectOption("30");
  await book.getByRole("button", { name: "Guardar" }).click();
  const finished = olalla.getByRole("region", { name: "Terminados (1)" });
  await expect(finished.getByRole("heading", { name: "Sempre en Galiza" })).toBeVisible();
  await expect(finished.getByRole("link", { name: "Ir a la conversación" })).toBeVisible();
  // Compact: no timeline and no progress control on a finished card.
  await expect(finished.getByRole("img")).toHaveCount(0);
  await expect(finished.getByLabel("¿Qué capítulo terminaste?")).toHaveCount(0);
  // Cantares gallegos is still being read.
  await expect(olalla.getByRole("heading", { level: 2, name: "Mis lecturas (1)" })).toBeVisible();
  // The way to the club's whole shelf.
  await olalla.getByRole("link", { name: "Ver todos los libros del club" }).click();
  await expect(olalla.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Club", exact: true })).toHaveAttribute("aria-current", "page");
});

test("15 readers (14 on cap. 5, 1 neighbour on cap. 6) show TÚ, '+13' and 'X'", async ({ browser }) => {
  const crowded = await newBook("Follas novas", 22);
  const names = [
    "Alba", "Branca", "Carmela", "Damián", "Erea", "Fuco", "Galla",
    "Iago", "Lía", "Marcos", "Marta", "Noa", "Sabela",
  ];
  const sameSpot = await Promise.all(names.map((n) => newMember(browser, n)));
  const neighbour = await newMember(browser, "Xela");
  await setProgress(olallaId, crowded, 5);
  for (const m of sameSpot) await setProgress(m.id, crowded, 5);
  // Adjacent chapter (< MIN_GAP = 11% on a 22-chapter book) stays visible as its own seal.
  await setProgress(neighbour.id, crowded, 6);

  await olalla.goto("/es");
  const bookCard = card(olalla, "Follas novas");
  const timeline = bookCard.getByRole("img");
  await expect(timeline.getByText("TÚ", { exact: true })).toBeVisible();
  await expect(timeline.getByText("+13", { exact: true })).toBeVisible();
  await expect(timeline.getByText("X", { exact: true })).toBeVisible();

  await bookCard.getByRole("button", { name: "Ver los 15 lectores" }).click();
  const readersList = bookCard.getByRole("list");
  await expect(readersList.getByText("hasta cap. 6")).toBeVisible();
  await expect(readersList.getByText("Xela")).toBeVisible();
  await expect(readersList.getByText("Marta")).toBeVisible();
  await expect(readersList.getByText("hasta cap. 5 (14)")).toBeVisible();
});
