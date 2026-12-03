// M6: the two shelves and reading late. Books has the club's shelf (the
// books the club read, by the book's month) and mine (the books I
// finished, by when I finished them). A spine pulls out to show its card,
// whose quotes follow the spoiler rule; a book I haven't read invites me
// to read it now, with counts only. Home says when a book of this month
// still needs another reader to count.

import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  ensureClub,
  inMonth,
  newBook,
  newMember,
  newNote,
  newQuote,
  revealedRatings,
  setCloth,
  setPickedBy,
  setReading,
} from "./fixtures";

test.describe.configure({ mode: "serial" });

const thisYear = String(new Date().getFullYear());
const lastYear = String(new Date().getFullYear() - 1);
const yearOf = (offset: number) => String(inMonth(offset).getFullYear());

let rosalia: Page;
let curros: Page;
let pondal: Page;
let arraianos: string;
// Rosalía's and Curros's member ids.
let readers: [string, string];

const shelf = (page: Page, year: string) => page.getByRole("region", { name: `Estante de ${year}` });
const spine = (scope: Page | Locator, title: string) => scope.getByRole("button", { name: new RegExp(`^${title},`) });

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  const r = await newMember(browser, "Rosalía");
  const c = await newMember(browser, "Curros");
  const p = await newMember(browser, "Pondal");
  const o = await newMember(browser, "Otero");
  [rosalia, curros, pondal] = [r.page, c.page, p.page];
  readers = [r.id, c.id];
  const now = Date.now();

  // Last month's club reading: Rosalía and Curros joined in its month.
  // Rosalía finished an hour ago; Curros is behind, on chapter 3. Otero
  // read it later and rated it then.
  arraianos = await newBook("Arraianos", 10, { monthOffset: -1 });
  await setPickedBy(arraianos, r.id);
  await setReading(r.id, arraianos, 10, { joinedAt: inMonth(-1), finishedAt: new Date(now - 3600_000) });
  await setReading(c.id, arraianos, 3, { joinedAt: inMonth(-1) });
  await setReading(o.id, arraianos, 10, { finishedAt: new Date(now - 7200_000) });
  await newQuote(arraianos, r.id, 2, "Cita temperá da raia");
  await newQuote(arraianos, r.id, 8, "Cita do final da raia");
  await newNote(arraianos, r.id, 1, "Primeira nota");
  await newNote(arraianos, r.id, 9, "Nota do final");
  await revealedRatings(arraianos, [
    [r.id, 8],
    [c.id, 7],
    [o.id, 9, true],
  ]);

  // Last month's book with a single reader: not the club's, but Rosalía's.
  const soidade = await newBook("Soidade", 8, { monthOffset: -1 });
  await setReading(r.id, soidade, 8, { joinedAt: inMonth(-1), finishedAt: new Date(now - 2 * 3600_000) });

  // Last year's club reading that Rosalía finished just now: on the club's
  // shelf by its month, on hers by this year.
  const vello = await newBook("Vello libro", 12, { monthOffset: -12 });
  await setReading(r.id, vello, 12, { joinedAt: inMonth(-12), finishedAt: new Date(now - 60_000) });
  await setReading(c.id, vello, 12, { joinedAt: inMonth(-12), finishedAt: inMonth(-12, 20) });

  // This month's book with one reader.
  const solitario = await newBook("Libro solitario", 10);
  await setReading(r.id, solitario, 1);
});

test("Books has the club's shelf and mine", async () => {
  await rosalia.goto("/es/books");
  // Rosalía reads books: hers first.
  await expect(rosalia.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Míos", exact: true })).toHaveAttribute("aria-current", "page");
  await rosalia.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Club", exact: true }).click();
  await expect(rosalia.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Club", exact: true })).toHaveAttribute("aria-current", "page");
  // The URL from before M6 still opens the club's.
  await rosalia.goto("/es/books?tab=all");
  await expect(rosalia.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Club", exact: true })).toHaveAttribute("aria-current", "page");
});

test("the club's shelf holds the books the club read, by month", async () => {
  await expect(spine(shelf(rosalia, yearOf(-1)), "Arraianos")).toBeVisible();
  await expect(spine(shelf(rosalia, lastYear), "Vello libro")).toBeVisible();
  // One reader in its month: not a club reading.
  await expect(spine(rosalia, "Soidade")).toBeHidden();
  // The spine names the book and carries the club's rating.
  await expect(spine(rosalia, "Arraianos")).toHaveAccessibleName(/^Arraianos, de Autora de proba, .+, Nota del club: 7,5 de 10$/);
});

test("a spine shows the rating as ten boxes, without the number", async () => {
  const book = spine(shelf(rosalia, yearOf(-1)), "Arraianos");
  // No number on the spine: only the title, the author and the month.
  expect(await book.innerText()).not.toMatch(/\d/);
  // 7.5 rounds to 8 filled boxes out of 10.
  const sticker = book.locator("[data-rating-sticker]");
  await expect(sticker.locator("i")).toHaveCount(10);
  await expect(sticker.locator("i[data-on=true]")).toHaveCount(8);
  // The author on a spine is whole or not there: never cut.
  const authors = await rosalia.locator("[data-spine-author]").evaluateAll((els) =>
    els.map((e) => {
      const box = e.parentElement!.getBoundingClientRect();
      const a = e.getBoundingClientRect();
      const inside = a.left >= box.left - 0.5 && a.right <= box.right + 0.5 && a.top >= box.top - 0.5 && a.bottom <= box.bottom + 0.5;
      const outside = a.left >= box.right - 0.5 || a.right <= box.left + 0.5;
      return inside || outside;
    }),
  );
  expect(authors.length).toBeGreaterThan(0);
  expect(authors.every(Boolean)).toBe(true);
  // No sticker without a revealed rating.
  await expect(spine(shelf(rosalia, lastYear), "Vello libro").locator("[data-rating-sticker]")).toHaveCount(0);
});

test("a long title stands vertical in two columns at most, then an ellipsis", async () => {
  // Not `line-clamp`: WebKit (every browser on iOS) lays `-webkit-box`
  // out horizontally, so the spine's title was cut across, not down.
  const title = "Memorias dun home de acción en tempos difíciles e revoltos";
  const id = await newBook(title, 10, { monthOffset: -2 });
  await setReading(readers[0], id, 10, { joinedAt: inMonth(-2), finishedAt: inMonth(-2, 20) });
  await setReading(readers[1], id, 10, { joinedAt: inMonth(-2) });
  await rosalia.goto("/es/books?tab=club");
  const text = spine(shelf(rosalia, yearOf(-2)), title).locator("[data-spine-title]");
  await expect(text).toHaveText(/^Memorias dun home .*…$/);
  const box = await text.evaluate((e) => ({
    mode: getComputedStyle(e).writingMode,
    columns: e.getBoundingClientRect().width / parseFloat(getComputedStyle(e).lineHeight),
    over: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1,
  }));
  expect(box.mode).toBe("vertical-rl");
  expect(box.columns).toBeLessThanOrEqual(2.01);
  expect(box.over).toBe(false);
});

test("my shelf holds what I finished, by when I finished it", async () => {
  await rosalia.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Míos", exact: true }).click();
  await expect(rosalia.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Míos", exact: true }).filter({ visible: true })).toHaveAttribute("aria-current", "page");
  // Only the visible one: Next keeps the club's tab mounted but hidden.
  const mine = shelf(rosalia, thisYear).filter({ visible: true });
  await expect(spine(mine, "Soidade")).toBeVisible();
  // Last year's book finished now sits on this year's shelf; the one
  // nobody else read is on it too; newest finish first.
  const names = await mine.getByRole("button", { name: /, de Autora de proba,/ }).evaluateAll((els) =>
    els.map((e) => e.getAttribute("aria-label")?.split(",")[0]),
  );
  expect(names.filter((n) => ["Vello libro", "Arraianos", "Soidade"].includes(n ?? ""))).toEqual([
    "Vello libro",
    "Arraianos",
    "Soidade",
  ]);
  // What I'm reading now stays a list.
  await expect(rosalia.getByRole("region", { name: "Leyendo" })).toContainText("Libro solitario");
});

test("pulling a spine out shows its card", async () => {
  await rosalia.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Club", exact: true }).click();
  const book = spine(rosalia, "Arraianos");
  await expect(book).toHaveAttribute("aria-expanded", "false");
  await book.click();
  await expect(book).toHaveAttribute("aria-expanded", "true");
  const card = rosalia.getByRole("article", { name: "Arraianos" });
  await expect(card).toBeVisible();
  // Focus moves to the card, under the shelf, a region named by its title.
  await expect(rosalia.getByRole("region", { name: "Arraianos" })).toBeFocused();
  // With a ring you can see.
  expect(await rosalia.getByRole("region", { name: "Arraianos" }).evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe(
    "none",
  );
  await expect(card).toContainText("Lo eligió Rosalía");
  // Where you look closer, the boxes come with the number.
  const bar = card.getByRole("img", { name: "Nota del club: 7,5 de 10" });
  await expect(bar).toBeVisible();
  await expect(bar).toHaveText("7,5");
  await expect(bar.locator("i[data-on=true]")).toHaveCount(8);
  await expect(card).toContainText("1 lectura más tarde: 9 de 10");
  await expect(card).toContainText("Cita temperá da raia");
  await expect(card).toContainText("Cita do final da raia");
  await expect(card.getByRole("link", { name: "Ir a la conversación" })).toHaveAttribute("href", `/es/books/${arraianos}`);

  // One at a time.
  await spine(rosalia, "Vello libro").click();
  await expect(rosalia.getByRole("article", { name: "Vello libro" })).toBeVisible();
  await expect(card).toBeHidden();
  await expect(book).toHaveAttribute("aria-expanded", "false");

  // Putting it back returns focus to its spine.
  await rosalia.getByRole("button", { name: "Devolverlo al estante" }).filter({ visible: true }).click();
  await expect(rosalia.getByRole("article", { name: "Vello libro" })).toBeHidden();
  await expect(spine(rosalia, "Vello libro")).toBeFocused();

  // Escape puts it back too, from the card or from its open spine.
  await spine(rosalia, "Vello libro").click();
  await expect(rosalia.getByRole("region", { name: "Vello libro" })).toBeFocused();
  await rosalia.keyboard.press("Escape");
  await expect(rosalia.getByRole("article", { name: "Vello libro" })).toBeHidden();
  await expect(spine(rosalia, "Vello libro")).toBeFocused();
  await spine(rosalia, "Vello libro").click();
  await spine(rosalia, "Vello libro").focus();
  await rosalia.keyboard.press("Escape");
  await expect(spine(rosalia, "Vello libro")).toHaveAttribute("aria-expanded", "false");
});

test("a card's quotes follow the spoiler rule for a member behind", async () => {
  await curros.goto("/es/books?tab=club");
  await spine(curros, "Arraianos").click();
  const card = curros.getByRole("article", { name: "Arraianos" });
  await expect(card).toContainText("Cita temperá da raia");
  await expect(card).toContainText("1 cita más adelante");
  await expect(card.getByText("Cita do final da raia")).toHaveCount(0);
  // Not in the page at all, not even hidden.
  expect(await curros.content()).not.toContain("Cita do final da raia");
  // Curros reads it: no invitation to read it.
  await expect(card.getByRole("button", { name: "Léelo ahora" })).toHaveCount(0);
});

test("a book I haven't read invites me to read it now, with counts only", async () => {
  // Pondal reads nothing: Books opens on the club's.
  await pondal.goto("/es/books");
  await expect(pondal.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Club", exact: true })).toHaveAttribute("aria-current", "page");
  const book = spine(pondal, "Arraianos");
  await expect(book).toHaveAccessibleName(/no lo has leído/);
  await book.click();
  const card = pondal.getByRole("article", { name: "Arraianos" });
  await expect(card).toContainText("Te está esperando");
  await expect(card).toContainText("2 notas y 2 citas");
  // Counts only: nothing anyone wrote.
  const html = await pondal.content();
  for (const text of ["Cita temperá da raia", "Cita do final da raia", "Primeira nota", "Nota do final"]) {
    expect(html).not.toContain(text);
  }

  await card.getByRole("button", { name: "Léelo ahora" }).click();
  await expect(pondal).toHaveURL(new RegExp(`/es/books/${arraianos}$`));
  await expect(pondal.getByRole("button", { name: "Dejar de leerlo" })).toBeVisible();
  // And it's on home like any unfinished book.
  await pondal.getByRole("link", { name: "Inicio" }).click();
  await expect(
    pondal.getByRole("region", { name: /Mis lecturas/ }).getByRole("heading", { name: "Arraianos" }),
  ).toBeVisible();
});

test("the shelf can be shown as a list", async () => {
  await rosalia.goto("/es/books?tab=club");
  await rosalia.getByRole("button", { name: "Ver como lista" }).click();
  const row = shelf(rosalia, yearOf(-1)).getByRole("button", { name: /Arraianos/ });
  await expect(row).toBeVisible();
  await expect(row.getByRole("img", { name: "Nota del club: 7,5 de 10" })).toHaveText("7,5");
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(rosalia.getByRole("article", { name: "Arraianos" })).toBeVisible();
  await rosalia.getByRole("button", { name: "Ver como estantería" }).click();
  await expect(spine(rosalia, "Arraianos")).toBeVisible();
});

test("a full shelf wraps into rows on a wide screen and scrolls sideways on a phone", async ({ browser }) => {
  const r = await newMember(browser, "Lamas");
  const c = await newMember(browser, "Carré");
  for (let i = 1; i <= 12; i++) {
    const tomo = await newBook(`Tomo ${i}`, 30, { monthOffset: -2 });
    await setReading(r.id, tomo, 30, { joinedAt: inMonth(-2), finishedAt: inMonth(-2, 20) });
    await setReading(c.id, tomo, 30, { joinedAt: inMonth(-2) });
  }
  const page = r.page;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/es/books?tab=club");
  const year = shelf(page, yearOf(-2));
  await expect(spine(year, "Tomo 12")).toBeVisible();
  // Measured and laid out in rows (not the phone scroller).
  await expect(year).not.toHaveAttribute("tabindex", "0");
  // Every spine inside the column, none clipped, in more than one row.
  const fit = await year.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const spines = [...el.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
    return {
      inside: spines.every((b) => b.left >= box.left - 0.5 && b.right <= box.right + 0.5),
      rows: new Set(spines.map((b) => Math.round(b.bottom))).size,
      count: spines.length,
    };
  });
  expect(fit.count).toBeGreaterThanOrEqual(12);
  expect(fit.inside).toBe(true);
  expect(fit.rows).toBeGreaterThan(1);

  // On a phone: one row that scrolls, focusable for the keyboard.
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(year).toHaveAttribute("tabindex", "0");
  await year.focus();
  expect(await year.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => year.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
});

test("narrow spines fit every month label, and a dark cloth's rating shows", async ({ browser }) => {
  const r = await newMember(browser, "Seoane");
  const c = await newMember(browser, "Dieste");
  // A thin book (44px) for each of the last twelve months, all of them
  // bound in marino, rated 6.
  for (let offset = -1; offset >= -12; offset--) {
    const id = randomUUID();
    await newBook(`Delgado ${-offset}`, 5, { monthOffset: offset, id, author: "Ana Lois" });
    await setCloth(id, "marino");
    await setReading(r.id, id, 5, { joinedAt: inMonth(offset), finishedAt: inMonth(offset, 20) });
    await setReading(c.id, id, 5, { joinedAt: inMonth(offset) });
    await revealedRatings(id, [
      [r.id, 6],
      [c.id, 6],
    ]);
  }
  const page = r.page;
  for (const lang of ["gl", "es", "en"]) {
    await page.goto(`/${lang}/books?tab=club`);
    await expect(page.getByRole("button", { name: /^Delgado 12,/ })).toBeVisible();
    // "SEPT", "MAIO", "XUÑO"... none overflows its label.
    const over = await page
      .locator("[data-month-label]")
      .filter({ visible: true })
      .evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    expect(over, lang).toEqual([]);
  }
  // On a dark cloth the boxes are in the spine's text colour, not ink on it.
  const thin = page.getByRole("button", { name: /^Delgado 1,/ });
  expect(await thin.evaluate((el) => el.getBoundingClientRect().width)).toBeCloseTo(44, 0);
  const colours = await thin.evaluate((el) => ({
    spine: getComputedStyle(el).backgroundColor,
    on: getComputedStyle(el.querySelector("[data-rating-sticker] i[data-on=true]")!).backgroundColor,
    off: getComputedStyle(el.querySelector("[data-rating-sticker] i[data-on=false]")!).backgroundColor,
  }));
  expect(colours.on).not.toBe(colours.spine);
  // Empty boxes are holes onto the spine's own ground.
  expect(colours.off).toBe("rgba(0, 0, 0, 0)");
  await expect(thin.locator("[data-rating-sticker] i[data-on=true]")).toHaveCount(6);
  // A short author fits whole, inside the spine.
  const author = await thin.locator("[data-spine-author]").evaluate((e) => {
    const box = e.parentElement!.getBoundingClientRect();
    const a = e.getBoundingClientRect();
    return a.right <= box.right + 0.5 && a.left >= box.left - 0.5 && a.bottom <= box.bottom + 0.5;
  });
  expect(author).toBe(true);
});

test("home says when a book of this month needs another reader", async () => {
  const line = "Falta otro lector para que cuente como lectura del club.";
  await rosalia.goto("/es");
  await expect(rosalia.getByRole("article", { name: "Libro solitario" })).toContainText(line);
  // Also on the card of the book to join.
  await curros.goto("/es");
  const join = curros.getByRole("article", { name: "Libro solitario" });
  await expect(join).toContainText(line);
  await join.getByRole("button", { name: "Me apunto" }).click();
  await expect(curros.getByRole("region", { name: /Mis lecturas/ }).getByRole("article", { name: "Libro solitario" })).not.toContainText(
    line,
  );
});
