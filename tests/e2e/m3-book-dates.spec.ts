// M3: the book form's dates speak the app's language, whatever the
// phone's. The month is two selects (month names from the app), and the
// native meetup picker gets the chosen date written out under it.

import { randomUUID } from "node:crypto";

import { createClient } from "@libsql/client";
import { expect, type Page, test } from "@playwright/test";

import { ensureClub, newMember } from "./fixtures";

test.describe.configure({ mode: "serial" });

const db = createClient({ url: "file:./data/e2e.db", timeout: 5000 });
const ready = db.execute("PRAGMA busy_timeout = 5000");

const nextYear = new Date().getFullYear() + 1;
let admin: Page;
let bookId: string;
let oldBookId: string;

test.beforeAll(async ({ browser }) => {
  await ready;
  await ensureClub(10);
  admin = (await newMember(browser, "Uxía", { admin: true, avatar: "🦉" })).page;
});

test.afterAll(async () => {
  // Leave the shelf as the other specs expect it.
  const ids = [bookId ?? "", oldBookId ?? ""];
  await db.execute({ sql: "DELETE FROM progress WHERE book_id IN (?, ?)", args: ids });
  await db.execute({ sql: "DELETE FROM books WHERE id IN (?, ?)", args: ids });
});

test("month and year selects in Galician post the right month; the meetup is written in Galician", async () => {
  await admin.goto("/gl/books/new");
  const month = admin.getByLabel("Mes", { exact: true });
  const year = admin.getByLabel("Ano", { exact: true });
  // Month names come from the app's language, not the browser's (es-ES).
  await expect(month.locator("option")).toHaveText([
    "Xaneiro",
    "Febreiro",
    "Marzo",
    "Abril",
    "Maio",
    "Xuño",
    "Xullo",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Decembro",
  ]);
  // Defaults to this month.
  const now = new Date();
  await expect(month).toHaveValue(String(now.getMonth() + 1).padStart(2, "0"));
  await expect(year).toHaveValue(String(now.getFullYear()));
  await expect(year.locator("option")).toHaveText([-1, 0, 1, 2].map((n) => String(now.getFullYear() + n)));

  await admin.getByLabel("Título").fill("Memorias dun neno labrego");
  await admin.getByLabel("Autor/a").fill("Xosé Neira Vilas");
  const length = admin.getByLabel("Número de capítulos");
  await expect(length).toHaveAttribute("autocomplete", "transaction-amount");
  await length.fill("12");
  await month.selectOption({ label: "Marzo" });
  await year.selectOption(String(nextYear));

  // Nothing written until there's a date; then it follows the picker.
  const meetup = admin.getByLabel("Data e hora da quedada (opcional)");
  const preview = admin.locator("[aria-live=polite]").filter({ hasText: /\S/ });
  await expect(preview).toHaveCount(0);
  await meetup.fill("2027-01-28T20:00");
  await expect(admin.getByText("Quedada: xoves, 28 de xaneiro, 20:00", { exact: true })).toBeVisible();
  await meetup.fill("2027-01-29T19:30");
  await expect(admin.getByText("Quedada: venres, 29 de xaneiro, 19:30", { exact: true })).toBeVisible();

  await admin.getByRole("button", { name: "Crear libro" }).click();
  await expect(admin).toHaveURL(/\/gl\/books\/[0-9a-f-]{36}$/);
  const r = await db.execute("SELECT id, month, meeting_at FROM books WHERE title = 'Memorias dun neno labrego'");
  bookId = String(r.rows[0]?.id);
  expect(r.rows[0]?.month).toBe(`${nextYear}-03`);
  expect(r.rows[0]?.meeting_at).toBe("2027-01-29T19:30");
});

test("editing keeps the month, the year and the meetup", async () => {
  await admin.goto(`/gl/books/${bookId}/edit`);
  await expect(admin.getByLabel("Mes", { exact: true })).toHaveValue("03");
  await expect(admin.getByLabel("Ano", { exact: true })).toHaveValue(String(nextYear));
  await expect(admin.getByLabel("Data e hora da quedada (opcional)")).toHaveValue("2027-01-29T19:30");
  await expect(admin.getByText("Quedada: venres, 29 de xaneiro, 19:30", { exact: true })).toBeVisible();

  // In Spanish, the same book reads in Spanish.
  await admin.goto(`/es/books/${bookId}/edit`);
  await expect(admin.getByLabel("Mes", { exact: true }).locator("option:checked")).toHaveText("Marzo");
  await expect(admin.getByText("Quedada: viernes, 29 de enero, 19:30", { exact: true })).toBeVisible();

  await admin.goto(`/gl/books/${bookId}/edit`);
  await admin.getByLabel("Mes", { exact: true }).selectOption({ label: "Decembro" });
  // Clearing the meetup clears what's written under it.
  await admin.getByLabel("Data e hora da quedada (opcional)").fill("");
  await expect(admin.getByText("Quedada: venres, 29 de xaneiro, 19:30", { exact: true })).toHaveCount(0);
  await admin.getByRole("button", { name: "Gardar" }).click();
  await expect(admin).toHaveURL(new RegExp(`/gl/books/${bookId}$`));
  const r = await db.execute({ sql: "SELECT month, meeting_at FROM books WHERE id = ?", args: [bookId] });
  expect(r.rows[0]?.month).toBe(`${nextYear}-12`);
  expect(r.rows[0]?.meeting_at).toBeNull();
});

test("an old book's year stays selectable when editing", async () => {
  oldBookId = randomUUID();
  await db.execute({
    sql: "INSERT INTO books (id, title, author, month, anchor_unit, length) VALUES (?, 'Os vellos non deben de namorarse', 'Castelao', '2019-05', 'chapter', 3)",
    args: [oldBookId],
  });
  await admin.goto(`/gl/books/${oldBookId}/edit`);
  await expect(admin.getByLabel("Ano", { exact: true })).toHaveValue("2019");
  await expect(admin.getByLabel("Mes", { exact: true })).toHaveValue("05");
  await admin.getByRole("button", { name: "Gardar" }).click();
  await expect(admin).toHaveURL(new RegExp(`/gl/books/${oldBookId}$`));
  const after = await db.execute({ sql: "SELECT month FROM books WHERE id = ?", args: [oldBookId] });
  expect(after.rows[0]?.month).toBe("2019-05");
});
