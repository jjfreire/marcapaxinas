// M3: managing books. A club setting says who adds books; whoever added a
// book and admins edit it (never shorter than what's already used) and
// delete it, with everything in it, after a warning with the counts.

import { randomUUID } from "node:crypto";

import { createClient } from "@libsql/client";
import { expect, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

const db = createClient({ url: "file:./data/e2e.db", timeout: 5000 });
const ready = db.execute("PRAGMA busy_timeout = 5000");

let admin: Page;
let ana: Page;
let bea: Page;
let anaId: string;
let beaId: string;
let anaBook: string;

async function setBooksAddedBy(value: "Cualquier miembro" | "Solo quien administra el club") {
  await admin.goto("/es/club/settings");
  await admin.getByLabel("Quién añade libros").selectOption({ label: value });
  await admin.getByRole("button", { name: "Guardar" }).click();
  await expect(admin.getByText("Guardado.")).toBeVisible();
}

async function count(table: string, bookId: string) {
  const r = await db.execute({ sql: `SELECT count(*) AS n FROM ${table} WHERE book_id = ?`, args: [bookId] });
  return Number(r.rows[0]?.n);
}

test.beforeAll(async ({ browser }) => {
  await ready;
  await ensureClub(10);
  const a = await newMember(browser, "Xela", { admin: true, avatar: "🦉" });
  const n = await newMember(browser, "Ana", { avatar: "🐢" });
  const b = await newMember(browser, "Bea", { avatar: "🐝" });
  [admin, ana, bea, anaId, beaId] = [a.page, n.page, b.page, n.id, b.id];
});

test.afterAll(async () => {
  // Leave the shared club as the other specs expect it.
  await db.execute("UPDATE club SET books_added_by = 'everyone' WHERE id = 1");
});

test("with 'only admins', members can't add books", async () => {
  // Ana opens the form while members may still add books...
  await ana.goto("/es/books/new");
  await ana.getByLabel("Título").fill("Sempre en Galiza");
  await ana.getByLabel("Autor/a").fill("Castelao");
  await ana.getByLabel("Número de capítulos").fill("10");

  // ...and an admin changes the setting before she sends it.
  await setBooksAddedBy("Solo quien administra el club");
  await ana.getByRole("button", { name: "Crear libro" }).click();
  await expect(ana.getByText("Solo quien administra el club puede hacer esto.")).toBeVisible();
  // What she typed is still there.
  await expect(ana.getByLabel("Título")).toHaveValue("Sempre en Galiza");

  await ana.goto("/es/books?tab=club");
  await expect(ana.getByRole("heading", { name: "Libros" })).toBeVisible();
  await expect(ana.getByRole("link", { name: "Añadir un libro" })).toHaveCount(0);
  await ana.goto("/es/books/new");
  await expect(ana.getByText("Solo quien administra el club puede hacer esto.")).toBeVisible();
  await expect(ana.getByLabel("Título")).toHaveCount(0);

  // Admins still can.
  await admin.goto("/es/books?tab=club");
  await expect(admin.getByRole("link", { name: "Añadir un libro" })).toBeVisible();
});

test("with 'every member', a member adds a book and edits only her own", async () => {
  await setBooksAddedBy("Cualquier miembro");
  await ana.goto("/es/books?tab=club");
  await ana.getByRole("link", { name: "Añadir un libro" }).click();
  await ana.getByLabel("Título").fill("Sempre en Galiza");
  await ana.getByLabel("Autor/a").fill("Castelao");
  await ana.getByLabel("Número de capítulos").fill("10");
  await ana.getByRole("button", { name: "Crear libro" }).click();
  await expect(ana).toHaveURL(/\/es\/books\/[0-9a-f-]{36}$/);

  const r = await db.execute({ sql: "SELECT id, created_by FROM books WHERE title = 'Sempre en Galiza'" });
  anaBook = String(r.rows[0]?.id);
  expect(r.rows[0]?.created_by).toBe(anaId);

  await ana.goto(`/es/books/${anaBook}`);
  await ana.getByRole("link", { name: "Editar libro" }).click();
  await expect(ana.getByText("El progreso se marca por capítulo. Eso no se puede cambiar.")).toBeVisible();
  await expect(ana.getByLabel("Número de capítulos")).toHaveValue("10");
  await ana.getByLabel("Título").fill("Sempre en Galiza (edición completa)");
  await ana.getByLabel("Lugar de la quedada (opcional)").fill("Café Derby");
  await ana.getByRole("button", { name: "Guardar" }).click();
  await expect(ana).toHaveURL(new RegExp(`/es/books/${anaBook}$`));
  await expect(ana.getByRole("heading", { name: "Sempre en Galiza (edición completa)" })).toBeVisible();

  // Someone else's book: no link, and the page refuses.
  const other = await newBook("Xente ao lonxe", 12);
  await ana.goto(`/es/books/${other}`);
  await expect(ana.getByRole("heading", { name: "Xente ao lonxe" })).toBeVisible();
  await expect(ana.getByRole("link", { name: "Editar libro" })).toHaveCount(0);
  await ana.goto(`/es/books/${other}/edit`);
  await expect(ana.getByText("Solo quien añadió este libro o quien administra el club puede cambiarlo.")).toBeVisible();
  await expect(ana.getByLabel("Título")).toHaveCount(0);

  await bea.goto(`/es/books/${anaBook}`);
  await expect(bea.getByRole("link", { name: "Editar libro" })).toHaveCount(0);
  await bea.goto(`/es/books/${anaBook}/edit`);
  await expect(bea.getByText("Solo quien añadió este libro o quien administra el club puede cambiarlo.")).toBeVisible();
});

test("an admin edits anyone's book, never shorter than what's used", async () => {
  // Bea read up to ch. 9 and left; a quote sits at ch. 8 (Ana wrote it,
  // then moved her progress back to 7).
  await setProgress(beaId, anaBook, 9);
  await db.execute({ sql: "UPDATE progress SET left_at = unixepoch() WHERE member_id = ? AND book_id = ?", args: [beaId, anaBook] });
  await setProgress(anaId, anaBook, 7);
  await db.execute({
    sql: "INSERT INTO quotes (id, book_id, member_id, position, text) VALUES (?, ?, ?, 8, 'Cita do capítulo oito')",
    args: [randomUUID(), anaBook, anaId],
  });

  await admin.goto(`/es/books/${anaBook}`);
  await admin.getByRole("link", { name: "Editar libro" }).click();
  await admin.getByLabel("Número de capítulos").fill("5");
  await admin.getByRole("button", { name: "Guardar" }).click();
  // The admin hasn't started it, so the error doesn't say where.
  await expect(admin.getByText("El libro ya se ha leído o comentado más allá de ese punto.")).toBeVisible();
  await expect(admin.getByLabel("Número de capítulos")).toHaveValue("5");

  await admin.getByLabel("Número de capítulos").fill("9");
  await admin.getByRole("button", { name: "Guardar" }).click();
  await expect(admin).toHaveURL(new RegExp(`/es/books/${anaBook}$`));
  const r = await db.execute({ sql: "SELECT length AS n FROM books WHERE id = ?", args: [anaBook] });
  expect(Number(r.rows[0]?.n)).toBe(9);
});

test("the length error doesn't say where content is past the editor's progress", async () => {
  // Bea read to ch. 250, wrote there, then moved her progress back to 100.
  // Ana, who added the book, is at ch. 20.
  const book = randomUUID();
  await db.execute({
    sql: "INSERT INTO books (id, title, author, month, anchor_unit, length, created_by) VALUES (?, 'Os papeis de Bea', 'Autora de proba', '2026-01', 'chapter', 300, ?)",
    args: [book, anaId],
  });
  await db.execute({
    sql: "INSERT INTO notes (id, book_id, member_id, position, body) VALUES (?, ?, ?, 250, 'Nota agochada')",
    args: [randomUUID(), book, beaId],
  });
  await setProgress(beaId, book, 100);
  await setProgress(anaId, book, 20);

  await ana.goto(`/es/books/${book}/edit`);
  await ana.getByLabel("Número de capítulos").fill("50");
  const response = ana.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/books/${book}/edit`));
  await ana.getByRole("button", { name: "Guardar" }).click();
  const body = await (await response).text();
  await expect(ana.getByText("El libro ya se ha leído o comentado más allá de ese punto.")).toBeVisible();
  expect(body).not.toContain("minLength");
  expect(body).not.toMatch(/[^0-9a-f-]250[^0-9a-f-]/);
  await expect(ana.locator("main")).not.toContainText("250");
  const r = await db.execute({ sql: "SELECT length AS n FROM books WHERE id = ?", args: [book] });
  expect(Number(r.rows[0]?.n)).toBe(300);

  // Once Ana has read that far herself, the number shows.
  await setProgress(anaId, book, 250);
  await ana.getByRole("button", { name: "Guardar" }).click();
  await expect(ana.getByText("No puede ser menos de 250: el libro ya se ha leído o comentado hasta ahí.")).toBeVisible();
});

test("deleting an empty book says there's nothing in it", async () => {
  const empty = await newBook("Un libro baleiro", 5);
  await admin.goto(`/es/books/${empty}/edit`);
  await admin.getByText("Borrar libro", { exact: true }).click();
  await expect(admin.getByText("Este libro no tiene notas, citas ni personajes.")).toBeVisible();
  await expect(admin.getByText("Esto es lo que se perderá:")).toHaveCount(0);
});

test("deleting a book warns with the counts and takes everything in it", async () => {
  const note = randomUUID();
  const character = randomUUID();
  await db.batch([
    { sql: "INSERT INTO notes (id, book_id, member_id, position, body) VALUES (?, ?, ?, 2, 'Unha nota')", args: [note, anaBook, anaId] },
    {
      sql: "INSERT INTO notes (id, book_id, member_id, parent_id, position, body) VALUES (?, ?, ?, ?, 3, 'Unha resposta')",
      args: [randomUUID(), anaBook, anaId, note],
    },
    {
      sql: "INSERT INTO characters (id, book_id, name, name_key, position) VALUES (?, ?, 'Rañolas', 'rañolas', 1)",
      args: [character, anaBook],
    },
    {
      sql: "INSERT INTO character_takes (id, character_id, member_id, position, body) VALUES (?, ?, ?, 2, 'Unha opinión')",
      args: [randomUUID(), character, anaId],
    },
    { sql: "INSERT INTO ratings (member_id, book_id, score) VALUES (?, ?, 8)", args: [anaId, anaBook] },
  ]);

  await ana.goto(`/es/books/${anaBook}/edit`);
  // The warning only shows after the first step.
  await expect(ana.getByRole("button", { name: "Sí, borrar el libro" })).toBeHidden();
  await ana.getByText("Borrar libro", { exact: true }).click();
  await expect(ana.getByText("2 notas y respuestas")).toBeVisible();
  await expect(ana.getByText("1 cita", { exact: true })).toBeVisible();
  await expect(ana.getByText("1 personaje, con sus opiniones")).toBeVisible();
  // Counts only: no text of what goes.
  await expect(ana.getByText("Unha nota")).toHaveCount(0);
  const exists = await db.execute({ sql: "SELECT count(*) AS n FROM books WHERE id = ?", args: [anaBook] });
  expect(Number(exists.rows[0]?.n)).toBe(1);

  await ana.getByRole("button", { name: "Sí, borrar el libro" }).click();
  await expect(ana).toHaveURL(/\/es\/books$/);
  await expect(ana.getByText("Sempre en Galiza")).toHaveCount(0);

  const gone = await db.execute({ sql: "SELECT count(*) AS n FROM books WHERE id = ?", args: [anaBook] });
  expect(Number(gone.rows[0]?.n)).toBe(0);
  for (const table of ["notes", "characters", "quotes", "progress", "ratings"]) {
    expect(await count(table, anaBook), table).toBe(0);
  }
  const takes = await db.execute({ sql: "SELECT count(*) AS n FROM character_takes WHERE character_id = ?", args: [character] });
  expect(Number(takes.rows[0]?.n)).toBe(0);
});
