// Binding cloths and the months to come (decided 2026-12-02). Each book
// gets a cloth when it's created, different from the two books before it
// in (month, created_at) order, and keeps it; migration 0012 dealt the
// existing books out cyclically. Spines are bound in their cloth with
// readable titles in both themes (a book I haven't read keeps its
// hatching), the shelf card and the book page's header show it as a
// strip, and the club's shelf ends this year's row with an empty place
// for each month to come, hidden from screen readers.

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { createClient } from "@libsql/client";
import { expect, type Page, test } from "@playwright/test";

import { bookCloth, inMonth, newBook, newMember, setCloth, setReading } from "./fixtures";

test.describe.configure({ mode: "serial" });

const cloths = ["granate", "botella", "marino", "tabaco", "pizarra", "ocre", "papel"];
const now = new Date();
const thisYear = String(now.getFullYear());
const lastYear = String(now.getFullYear() - 1);
const thisMonth = now.getMonth() + 1;

let admin: Page;
let read: string;
let unread: string;

const shelf = (page: Page, year: string) => page.getByRole("region", { name: `Estante de ${year}` });

test.beforeAll(async ({ browser }) => {
  const a = await newMember(browser, "Murguía", { admin: true });
  const x = await newMember(browser, "Lamas");
  const y = await newMember(browser, "Pintos");
  admin = a.page;
  // A club reading Murguía read, last month (this year's row, except in
  // January), one she didn't, and one of last year.
  read = await newBook("Tela lida", 10, { monthOffset: -1 });
  unread = await newBook("Tela sen ler", 10, { monthOffset: -1 });
  const old = await newBook("Tela vella", 10, { monthOffset: -13 });
  await setCloth(read, "granate");
  await setCloth(unread, "marino");
  await setCloth(old, "ocre");
  for (const [who, book, offset] of [
    [a.id, read, -1],
    [x.id, read, -1],
    [x.id, unread, -1],
    [y.id, unread, -1],
    [a.id, old, -13],
    [x.id, old, -13],
  ] as const) {
    await setReading(who, book, 10, { joinedAt: inMonth(offset), finishedAt: inMonth(offset, 20) });
  }
});

test("a new book's cloth differs from the two before it, and editing keeps it", async () => {
  // November, two years ahead: a month no other spec uses. Two books
  // already there, the newest last.
  const offset = 24 + 11 - thisMonth;
  const month = `${now.getFullYear() + 2}-11`;
  const first = await newBook("Tela primeira", 10, { monthOffset: offset });
  const second = await newBook("Tela segunda", 10, { monthOffset: offset });
  const t = Math.floor(Date.now() / 1000);
  await setCloth(first, "granate", t - 100);
  await setCloth(second, "botella", t - 50);

  const create = async (title: string) => {
    await admin.goto("/es/books/new");
    await admin.getByLabel("Título").fill(title);
    await admin.getByLabel("Autor/a").fill("Autora de proba");
    await admin.getByLabel("Mes", { exact: true }).selectOption({ label: "Noviembre" });
    await admin.getByLabel("Año", { exact: true }).selectOption(month.slice(0, 4));
    await admin.getByLabel("Número de capítulos").fill("10");
    await admin.getByRole("button", { name: "Crear libro" }).click();
    await expect(admin).toHaveURL(/\/es\/books\/[0-9a-f-]{36}$/);
    return admin.url().split("/").pop()!;
  };
  const third = await create("Tela terceira");
  const thirdCloth = await bookCloth(third);
  expect(cloths).toContain(thirdCloth);
  expect(["granate", "botella"]).not.toContain(thirdCloth);
  const fourth = await create("Tela cuarta");
  expect(["botella", thirdCloth]).not.toContain(await bookCloth(fourth));

  // The book page's header opens with a strip of its cloth.
  await expect(admin.locator(`header [data-cloth]`)).toHaveAttribute("data-cloth", await bookCloth(fourth));

  // Editing never changes it.
  await admin.goto(`/es/books/${third}/edit`);
  await admin.getByLabel("Título").fill("Tela terceira, editada");
  await admin.getByRole("button", { name: "Guardar" }).click();
  await expect(admin.getByRole("heading", { name: "Tela terceira, editada" })).toBeVisible();
  expect(await bookCloth(third)).toBe(thirdCloth);
});

test("migration 0012 deals the existing books' cloths out in turn", async () => {
  // The migrations up to 0011 on an empty database, ten books, then 0012.
  const db = createClient({ url: ":memory:" });
  const journal = JSON.parse(readFileSync("db/migrations/meta/_journal.json", "utf8"));
  const file = (tag: string) => readFileSync(`db/migrations/${tag}.sql`, "utf8");
  const run = async (sql: string) => {
    for (const s of sql.split("--> statement-breakpoint")) if (s.trim()) await db.execute(s);
  };
  const tags: string[] = journal.entries.map((e: { tag: string }) => e.tag);
  const at = tags.findIndex((t) => t.startsWith("0012_"));
  for (const tag of tags.slice(0, at)) await run(file(tag));
  // Inserted out of order: months shuffled, created_at backwards.
  for (let k = 0; k < 10; k++) {
    await db.execute({
      sql: "INSERT INTO books (id, title, author, month, anchor_unit, length, created_at) VALUES (?, 'T', 'A', ?, 'chapter', 10, ?)",
      args: [randomUUID(), `2026-0${(k % 5) + 1}`, 1000 - k],
    });
  }
  await run(file(tags[at]));
  const rows = await db.execute("SELECT cloth FROM books ORDER BY month, created_at");
  expect(rows.rows.map((r) => r.cloth)).toEqual([...cloths, ...cloths].slice(0, 10));
  db.close();
});

// WCAG contrast of two computed `rgb()` colours.
function contrast(a: string, b: string) {
  const lum = (c: string) => {
    const [r, g, b] = c.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
      const x = Number(v) / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("spines are bound in their cloth, readable in both themes", async ({ browser }) => {
  // One club reading of each cloth, which Añón read with Ben.
  const reader = await newMember(browser, "Añón");
  const other = await newMember(browser, "Ben");
  for (const cloth of cloths) {
    const id = await newBook(`Mostra ${cloth}`, 10, { monthOffset: -14 });
    await setCloth(id, cloth);
    await setReading(reader.id, id, 10, { joinedAt: inMonth(-14), finishedAt: inMonth(-14, 20) });
    await setReading(other.id, id, 10, { joinedAt: inMonth(-14) });
  }
  const page = reader.page;

  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/es/books?tab=club");
    for (const cloth of cloths) {
      const spine = page.getByRole("button", { name: new RegExp(`^Mostra ${cloth},`) });
      await expect(spine).toHaveAttribute("data-cloth", cloth);
      // Polled: the shelf swaps its phone row for wide rows once it has
      // measured itself, replacing the spine under our feet.
      await expect
        .poll(async () => {
          const { bg, fg } = await spine.evaluate((el) => ({
            bg: getComputedStyle(el).backgroundColor,
            fg: getComputedStyle(el).color,
          }));
          return bg && fg ? contrast(bg, fg) : 0;
        }, { message: `${cloth} ${scheme}` })
        .toBeGreaterThanOrEqual(4.5);
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  // The pulled-out card opens with a strip of the same cloth.
  await page.getByRole("button", { name: /^Mostra botella,/ }).click();
  await expect(page.getByRole("region", { name: "Mostra botella" }).locator("[data-cloth]")).toHaveAttribute(
    "data-cloth",
    "botella",
  );
});

test("a book I haven't read keeps its hatching, without a cloth", async () => {
  await admin.goto("/es/books?tab=club");
  const quiet = admin.getByRole("button", { name: /^Tela sen ler,/ });
  await expect(quiet).toBeVisible();
  await expect(quiet).not.toHaveAttribute("data-cloth");
  expect(await quiet.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("repeating-linear-gradient");
  await expect(admin.getByRole("button", { name: /^Tela lida,/ })).toHaveAttribute("data-cloth", "granate");
});

test("this year's row on the club's shelf ends with the months to come", async () => {
  await admin.goto("/es/books?tab=club");
  const row = shelf(admin, thisYear);
  if (thisMonth === 1) {
    // No book of this year on the shelf yet: no row of empty places.
    await expect(row).toHaveCount(0);
  } else {
    const ghosts = row.locator("[data-ghost]");
    // This month to December: no book of those months is on the shelf.
    await expect(ghosts).toHaveCount(13 - thisMonth);
    await expect(ghosts.first()).toHaveText(
      new Intl.DateTimeFormat("es", { month: "short", timeZone: "UTC" }).format(Date.UTC(2000, 11, 1)).replace(".", ""),
      { ignoreCase: true },
    );
    // Decorative: out of the accessibility tree, nothing to focus or tap.
    for (const ghost of await ghosts.all()) {
      await expect(ghost).toHaveAttribute("aria-hidden", "true");
      expect(await ghost.locator("button, a, [tabindex]").count()).toBe(0);
    }
    const listed = await row.getByRole("listitem").count();
    const spines = await row.getByRole("button").count();
    expect(listed).toBe(spines);
  }
  // Not on past years.
  await expect(shelf(admin, lastYear)).toBeVisible();
  await expect(shelf(admin, lastYear).locator("[data-ghost]")).toHaveCount(0);
  // Not on "Míos".
  await admin.goto("/es/books?tab=mine");
  await expect(shelf(admin, String(inMonth(-1, 20).getFullYear()))).toBeVisible();
  await expect(admin.locator("[data-ghost]").filter({ visible: true })).toHaveCount(0);
});
