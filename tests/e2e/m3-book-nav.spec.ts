// M3, from the maintainer's phone review: getting around a book's pages.
// The composers stay folded behind one button until asked for; index rows
// are links that look like them; and a compact bar with "←", the title
// and the tabs stays at the top while the page scrolls.

import { expect, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, newNote, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let bookId: string;
let lua: Page;
const title = "O porto das néboas";

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  // Months ago, so it stays off the screens other specs check (home, Books, Club).
  bookId = await newBook(title, 20, { monthOffset: -3 });
  const l = await newMember(browser, "Lúa", { avatar: "🐙" });
  await setProgress(l.id, bookId, 6);
  lua = l.page;
  // A phone, and enough notes at chapter 4 for its page to scroll.
  await lua.setViewportSize({ width: 390, height: 844 });
  for (let i = 1; i <= 12; i++) await newNote(bookId, l.id, 4, `Nota longa número ${i}. `.repeat(8));
});

const url = (path = "") => `/es/books/${bookId}${path}`;

test("the composer opens on tap and folds away after posting", async () => {
  await lua.goto(url());
  const toggle = lua.getByRole("button", { name: "Escribir una nota" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(lua.getByLabel("Nueva nota")).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // The button names the region it opens, and the focus goes into it.
  const region = lua.locator(`#${await toggle.getAttribute("aria-controls")}`);
  await expect(region.getByLabel("Nueva nota")).toBeFocused();

  await lua.getByLabel("Nueva nota").fill("Que noite tan longa");
  await lua.getByRole("button", { name: "Publicar nota" }).click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  await expect(lua.getByLabel("Nueva nota")).toBeHidden();
  await expect(lua.getByRole("navigation", { name: "Notas por punto del libro" })).toContainText("cap. 6");
});

test("each index row is one tall link to its position", async () => {
  await lua.goto(url());
  const row = lua.getByRole("navigation", { name: "Notas por punto del libro" }).getByRole("link", { name: /cap\. 4/ });
  await expect(row).toHaveAttribute("href", `/es/books/${bookId}/notes/4`);
  await expect(row).toContainText("12 notas");
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  await row.click();
  await expect(lua).toHaveURL(new RegExp(`/notes/4$`));
});

test("the bar stays on top while scrolling, and goes back from a chapter", async () => {
  await lua.goto(url("/notes/4"));
  const back = lua.getByRole("link", { name: "Volver a las notas" });
  await lua.locator("article").last().scrollIntoViewIfNeeded();
  // Stuck at the top, with the tabs and the title the header had.
  expect((await back.boundingBox())!.y).toBeLessThan(10);
  await expect(lua.getByRole("navigation", { name: "Secciones del libro" })).toBeInViewport();
  await expect(lua.getByText(title, { exact: true }).last()).toBeInViewport();
  await back.click();
  await expect(lua).toHaveURL(new RegExp(`/books/${bookId}$`));
});

test("from a character back to the list, and from a tab back to Books", async () => {
  await lua.goto(url("/characters"));
  await lua.getByRole("button", { name: "Añadir personaje" }).click();
  await lua.getByLabel("Nombre").fill("Milhomes");
  await lua.getByRole("button", { name: "Guardar personaje" }).click();
  const row = lua.getByRole("link", { name: /Milhomes/ });
  await expect(row).toContainText("0 opiniones");
  await row.click();
  await expect(lua.getByRole("heading", { name: "Milhomes" })).toBeVisible();

  await lua.getByRole("button", { name: "Escribir una opinión" }).click();
  await expect(lua.getByLabel("¿Qué te parece ahora?")).toBeFocused();

  await lua.getByRole("link", { name: "Volver a los personajes" }).click();
  await expect(lua).toHaveURL(new RegExp(`/books/${bookId}/characters$`));
  await lua.getByRole("link", { name: "Volver a los libros" }).click();
  await expect(lua).toHaveURL(/\/es\/books$/);
});
