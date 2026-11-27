// Final reflections: once you finish a book you can leave one (editable
// any time); only members who finished it read them, the others see how
// many there are.

import { expect, type Locator, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let ana: Page;
let bea: Page;
let caio: Page;
let bookId: string;

const card = (page: Page, title: string): Locator =>
  page.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

test.beforeAll(async ({ browser }) => {
  // No edit window at all: a reflection is still editable.
  await ensureClub(0);
  bookId = await newBook("Retornos de Rosalía", 10);
  const a = await newMember(browser, "Ana", { avatar: "🦊" });
  const b = await newMember(browser, "Bea", { avatar: "🐺" });
  const c = await newMember(browser, "Caio", { avatar: "🐌" });
  [ana, bea, caio] = [a.page, b.page, c.page];
  await setProgress(a.id, bookId, 10);
  await setProgress(b.id, bookId, 10);
  await setProgress(c.id, bookId, 4);
});

test("a finished reader is invited to leave a final reflection, once", async () => {
  await ana.setViewportSize({ width: 390, height: 640 });
  await ana.goto("/es");
  await card(ana, "Retornos de Rosalía").getByRole("link", { name: "Deja tu reflexión final" }).click();
  await expect(ana).toHaveURL(new RegExp(`/es/books/${bookId}#reflection-write$`));
  // On a phone, it lands on the composer, not the top of the page.
  await expect(ana.getByRole("button", { name: "Deja tu reflexión final" })).toBeInViewport();
  await expect(ana.getByRole("heading", { name: "Reflexiones finales", exact: true })).toBeVisible();
  await ana.getByRole("button", { name: "Deja tu reflexión final" }).click();
  await ana.getByLabel("Tu reflexión final").fill("O final pecha o círculo do primeiro capítulo");
  await ana.getByRole("button", { name: "Publicar reflexión" }).click();
  // The focus goes to the section once the composer is gone.
  await expect(ana.getByRole("heading", { name: "Reflexiones finales (1)" })).toBeFocused();
  await expect(ana.getByText("O final pecha o círculo do primeiro capítulo").filter({ visible: true })).toBeVisible();
  // Only one: the composer is gone, and so is the invite on home.
  await expect(ana.getByRole("button", { name: "Deja tu reflexión final" })).toHaveCount(0);
  await ana.goto("/es");
  await expect(card(ana, "Retornos de Rosalía").getByRole("link", { name: "Deja tu reflexión final" })).toBeHidden();
});

test("it can be edited any time, even with no edit window", async () => {
  await ana.goto(`/es/books/${bookId}`);
  const item = ana.locator("#reflections li").filter({ hasText: "O final pecha" });
  await item.getByRole("button", { name: "Editar" }).click();
  await expect(item.getByText("Puedes editarla cuando quieras.")).toBeVisible();
  await item.getByLabel("Editar").fill("O final pecha o círculo, e aínda me emociona");
  await item.getByRole("button", { name: "Guardar" }).click();
  await expect(ana.getByText("O final pecha o círculo, e aínda me emociona").filter({ visible: true })).toBeVisible();
});

test("those who finished read it (and hear of it); the others only see how many", async () => {
  await bea.goto(`/es/books/${bookId}`);
  await expect(bea.getByText("O final pecha o círculo, e aínda me emociona")).toBeVisible();
  await expect(bea.locator("#reflections li").first()).toContainText("Novedad");
  await bea.goto("/es");
  await bea.getByRole("button", { name: /^Avisos/ }).click();
  await expect(bea.getByRole("dialog").getByText("Novedad en «Retornos de Rosalía»")).toBeVisible();

  await caio.goto(`/es/books/${bookId}`);
  await expect(caio.getByText("Hay 1 reflexión final: la verás cuando termines el libro.")).toBeVisible();
  expect(await caio.content()).not.toContain("aínda me emociona");
  await expect(caio.getByRole("button", { name: "Deja tu reflexión final" })).toHaveCount(0);
});
