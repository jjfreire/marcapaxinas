// M3, from the maintainer's phone review: getting around a book's pages.
// The composers stay folded behind one button until asked for; index rows
// are links that look like them; and one 44px bar with "←" and the tabs
// stays at the top while the page scrolls, never covering what has focus.

import { expect, type Locator, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, newNote, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let bookId: string;
let lua: Page;
let outsider: Page;
const title = "O porto das néboas";

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  // Months ago, so it stays off the screens other specs check (home, Books, Club).
  bookId = await newBook(title, 20, { monthOffset: -3 });
  const l = await newMember(browser, "Lúa", { avatar: "🐙" });
  await setProgress(l.id, bookId, 6);
  lua = l.page;
  outsider = (await newMember(browser, "Telmo", { avatar: "🦀" })).page;
  // A phone, and more than a page of notes at chapter 4 for it to scroll.
  await lua.setViewportSize({ width: 390, height: 844 });
  for (let i = 1; i <= 22; i++) await newNote(bookId, l.id, 4, `Nota longa número ${i}. `.repeat(8));
});

const url = (path = "") => `/es/books/${bookId}${path}`;
const bar = (page: Page) => page.getByRole("navigation", { name: "Secciones del libro" }).locator("..");
const box = async (l: Locator) => (await l.boundingBox())!;

// Fully between the bottom of the sticky bar and the top of the bottom nav.
// Measured together on each try: the composer scrolls smoothly into view,
// and until the bar sticks to the top it moves with the page.
async function expectClear(page: Page, field: Locator) {
  await expect
    .poll(async () => {
      const [b, top, nav] = await Promise.all([box(field), box(bar(page)), box(page.getByRole("navigation", { name: "Principal" }))]);
      return b.y >= top.y + top.height && b.y + b.height <= nav.y;
    })
    .toBe(true);
}

test("the composer opens on tap, in view, and folds away after posting", async () => {
  await lua.goto(url());
  const toggle = lua.getByRole("button", { name: "Escribir una nota" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(lua.getByLabel("Nueva nota")).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // The button names the region it opens, and the focus goes into it.
  const region = lua.locator(`#${await toggle.getAttribute("aria-controls")}`);
  await expect(region.getByLabel("Nueva nota")).toBeFocused();
  await expectClear(lua, lua.getByLabel("Nueva nota"));

  await lua.getByLabel("Nueva nota").fill("Que noite tan longa");
  await lua.getByRole("button", { name: "Publicar nota" }).click();
  // Posting a note opens its chapter's page with the note focused
  // (navigation.spec.ts), and the composer there is folded.
  await expect(lua).toHaveURL(new RegExp(`/notes/6$`));
  await expect(lua.locator("article").filter({ hasText: "Que noite tan longa" })).toBeFocused();
  await expect(lua.getByRole("button", { name: "Escribir una nota" })).toHaveAttribute("aria-expanded", "false");
  await expect(lua.getByLabel("Nueva nota")).toBeHidden();
});

test("on a small phone too, the opened field is above the bottom nav", async () => {
  await lua.setViewportSize({ width: 320, height: 568 });
  await lua.goto(url("/notes/4"));
  await lua.getByRole("button", { name: "Escribir una nota" }).click();
  await expect(lua.getByLabel("Nueva nota")).toBeFocused();
  await expectClear(lua, lua.getByLabel("Nueva nota"));
  await lua.setViewportSize({ width: 390, height: 844 });
});

test("each index row is one tall link to its position", async () => {
  await lua.goto(url());
  const row = lua.getByRole("navigation", { name: "Notas por punto del libro" }).getByRole("link", { name: /cap\. 4/ });
  await expect(row).toHaveAttribute("href", `/es/books/${bookId}/notes/4`);
  await expect(row).toContainText("22 notas");
  expect((await box(row)).height).toBeGreaterThanOrEqual(56);
  await row.click();
  await expect(lua).toHaveURL(new RegExp(`/notes/4$`));
});

test("the bar is one row that stays on top, and the crumb goes up from a chapter", async () => {
  await lua.goto(url("/notes/4"));
  const back = lua.getByRole("navigation", { name: "Dónde estás" }).getByRole("link", { name: "Notas" });
  expect((await box(bar(lua))).height).toBeLessThanOrEqual(48);
  expect((await box(back)).height).toBeGreaterThanOrEqual(44);
  await lua.locator("article").last().scrollIntoViewIfNeeded();
  await expect(lua.getByRole("navigation", { name: "Secciones del libro" })).toBeInViewport();

  // "Show more" lands the first new note just below the bar.
  await lua.getByRole("link", { name: "Ver más notas" }).click();
  await expect(lua.locator("#t21")).toBeFocused();
  await expect
    .poll(async () => {
      const [top, target] = await Promise.all([box(bar(lua)), box(lua.locator("#t21"))]);
      const barBottom = top.y + top.height;
      return target.y >= barBottom && target.y < barBottom + 60;
    })
    .toBe(true);

  await back.click();
  await expect(lua).toHaveURL(new RegExp(`/books/${bookId}$`));
});

test("at 320px the bar fits in Galician, and Shift+Tab never hides under it", async () => {
  await lua.setViewportSize({ width: 320, height: 568 });
  await lua.goto(`/gl/books/${bookId}/notes/4`);
  const tabs = lua.getByRole("navigation", { name: "Seccións do libro" }).getByRole("link");
  await expect(tabs).toHaveText(["Notas", "Personaxes", "Citas"]);
  // Inside the 16px gutter.
  const right = (await lua.evaluate(() => document.documentElement.clientWidth)) - 16;
  const tops = new Set<number>();
  for (const t of await tabs.all()) {
    const b = await box(t);
    tops.add(Math.round(b.y));
    expect(b.x + b.width).toBeLessThanOrEqual(right);
  }
  expect(tops.size).toBe(1);

  // From the end of the page backwards, every focused control outside the
  // bar is clear of it.
  await lua.getByRole("button", { name: "Escribir unha nota" }).focus();
  for (let i = 0; i < 40; i++) {
    await lua.keyboard.press("Shift+Tab");
    const covered = await lua.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const barEl = document.querySelector('nav[aria-label="Seccións do libro"]')?.parentElement;
      if (!el || !barEl || barEl.contains(el) || el === document.body) return false;
      const a = el.getBoundingClientRect();
      const b = barEl.getBoundingClientRect();
      return a.top < b.bottom && a.bottom > b.top;
    });
    expect(covered).toBe(false);
  }
  await lua.setViewportSize({ width: 390, height: 844 });
});

test("from a character up to the list, and from a tab back to Books", async () => {
  await lua.goto(url("/characters"));
  await lua.getByRole("button", { name: "Añadir personaje" }).click();
  await lua.getByLabel("Nombre").fill("Milhomes");
  await lua.getByRole("button", { name: "Guardar personaje" }).click();
  // Adding a character opens its page.
  await expect(lua.getByRole("heading", { name: "Milhomes" })).toBeVisible();

  await lua.getByRole("button", { name: "Escribir una opinión" }).click();
  await expect(lua.getByLabel("¿Qué te parece ahora?")).toBeFocused();

  await lua.getByRole("navigation", { name: "Dónde estás" }).getByRole("link", { name: "Personajes" }).click();
  await expect(lua).toHaveURL(new RegExp(`/books/${bookId}/characters$`));
  const row = lua.getByRole("link", { name: /Milhomes/ });
  await expect(row).toContainText("0 opiniones");
  // Only the shown one: Next keeps the character's page mounted but hidden.
  await lua.getByRole("link", { name: "Volver a los libros" }).filter({ visible: true }).click();
  await expect(lua).toHaveURL(/\/es\/books$/);
});

test("with nothing to show, there's no bar, but still the way back", async () => {
  await outsider.goto(url());
  await expect(outsider.getByRole("heading", { name: "No estás leyendo este libro" })).toBeVisible();
  await expect(outsider.getByRole("link", { name: "Volver a los libros" })).toBeVisible();
  await expect(outsider.getByRole("navigation", { name: "Secciones del libro" })).toHaveCount(0);
});
