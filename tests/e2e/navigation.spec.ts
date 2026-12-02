// Wayfinding in a book's pages (PLAN.md, 2026-11-30): the "←" by the
// book's title always goes to Books; a chapter or a character says where it
// sits with a one-level crumb, its tab marked as an ancestor; characters
// have previous/next like chapters; what you write opens where it is, also
// past the first 20 notes; a reply notification opens its thread; and Books
// reopens on the shelf you looked at last.
//
// Order: this spec sorts after the m* ones. Its book is months old, so it
// stays off the screens the others check, and afterAll purges what it made.

import { expect, type Page, test } from "@playwright/test";

import {
  characterId,
  newBook,
  newCharacter,
  newMember,
  newNote,
  newVotingVote,
  purge,
  setMeeting,
  setProgress,
} from "./fixtures";

test.describe.configure({ mode: "serial" });

const made: { members: string[]; books: string[]; votes: string[] } = { members: [], books: [], votes: [] };
let bookId: string;
let iria: Page;
let brais: Page;
let ids: { iria: string; brais: string };
const title = "O camiño das estrelas";

test.beforeAll(async ({ browser }) => {
  bookId = await newBook(title, 20, { monthOffset: -3 });
  made.books.push(bookId);
  const i = await newMember(browser, "Iria", { admin: true, avatar: "🦊" });
  made.members.push(i.id);
  const b = await newMember(browser, "Brais", { avatar: "🐻" });
  made.members.push(b.id);
  ids = { iria: i.id, brais: b.id };
  [iria, brais] = [i.page, b.page];
  await setProgress(i.id, bookId, 10);
  await setProgress(b.id, bookId, 6);
  // More than a page of notes at chapter 5, all older than what the test
  // writes there, so a new one is the 22nd.
  for (let n = 1; n <= 21; n++) await newNote(bookId, b.id, 5, `Nota vella ${n}`, 3600 - n);
  await newNote(bookId, b.id, 2, "Unha nota no cap. 2", 3600);
  // Alphabetical: Antía (cap. 1), Bieito (cap. 8, past Brais), Carme (cap. 2).
  await newCharacter(bookId, i.id, "Antía", 1);
  await newCharacter(bookId, i.id, "Bieito", 8);
  await newCharacter(bookId, i.id, "Carme", 2);
});

test.afterAll(async () => {
  await purge(made);
});

const url = (path = "") => `/es/books/${bookId}${path}`;
const crumbs = (page: Page) => page.getByRole("navigation", { name: "Dónde estás" });
// Set from the client once the Books page shows.
const shelfCookie = async (page: Page) => (await page.context().cookies()).find((c) => c.name === "mp_shelf")?.value;
const tabs = (page: Page) => page.getByRole("navigation", { name: "Secciones del libro" });

test("on a chapter, the crumb goes up to the notes, the ← by the title to Books", async () => {
  await iria.goto(url("/notes/2"));
  // "NOTAS › CAP. 2": the tab's name links up, the chapter is the heading.
  const up = crumbs(iria).getByRole("link", { name: "Notas" });
  await expect(up).toHaveAttribute("href", url());
  expect((await up.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(crumbs(iria).getByRole("heading", { level: 2, name: "cap. 2" })).toBeVisible();
  // The Notes tab is an ancestor here, the current page on the index.
  await expect(tabs(iria).getByRole("link", { name: "Notas" })).toHaveAttribute("aria-current", "true");

  await up.click();
  await expect(iria).toHaveURL(new RegExp(`/books/${bookId}$`));
  await expect(tabs(iria).getByRole("link", { name: "Notas" }).filter({ visible: true })).toHaveAttribute("aria-current", "page");

  // The ← is the same on every book page: to Books.
  await iria.goto(url("/notes/2"));
  await iria.getByRole("link", { name: "Volver a los libros" }).click();
  await expect(iria).toHaveURL(/\/es\/books$/);
});

test("characters have previous and next in the list's order, skipping what's ahead", async () => {
  const [antia, bieito, carme] = await Promise.all(["Antía", "Bieito", "Carme"].map((name) => characterId(bookId, name)));
  const around = (page: Page) => page.getByRole("navigation", { name: "Personajes hasta donde has leído" });

  // Brais, at chapter 6, hasn't met Bieito (chapter 8): Antía leads to Carme.
  await brais.goto(url(`/characters/${antia}`));
  await expect(crumbs(brais).getByRole("link", { name: "Personajes" })).toHaveAttribute("href", url("/characters"));
  await expect(tabs(brais).getByRole("link", { name: "Personajes" })).toHaveAttribute("aria-current", "true");
  await expect(around(brais).getByRole("link")).toHaveText(["Siguiente: Carme →"]);
  await expect(brais.getByText("Bieito")).toHaveCount(0);
  await around(brais).getByRole("link", { name: "Siguiente: Carme" }).click();
  await expect(brais).toHaveURL(new RegExp(`/characters/${carme}$`));
  await expect(around(brais).getByRole("link").filter({ visible: true })).toHaveText(["← Anterior: Antía"]);

  // Iria, at chapter 10, has: Antía, Bieito, Carme.
  await iria.goto(url(`/characters/${bieito}`));
  await expect(around(iria).getByRole("link")).toHaveText(["← Anterior: Antía", "Siguiente: Carme →"]);
});

test("a note written from the index opens its chapter's page, focused", async () => {
  await iria.goto(url());
  await iria.getByRole("button", { name: "Escribir una nota" }).click();
  await iria.getByLabel("Nueva nota").fill("Escrita desde o índice");
  await iria.locator("#note-position").selectOption("7");
  await iria.getByRole("button", { name: "Publicar nota" }).click();
  await expect(iria).toHaveURL(new RegExp(`/books/${bookId}/notes/7$`));
  const note = iria.locator("article").filter({ hasText: "Escrita desde o índice" });
  await expect(note).toBeFocused();
  await expect(note).toBeInViewport();
  // Said politely, once, and the ring doesn't linger after the highlight.
  await expect(iria.getByRole("status").filter({ hasText: "Nota publicada" }).filter({ visible: true })).toHaveCount(1);
  await expect(note).not.toBeFocused({ timeout: 5000 });

  // The `?note=` is gone from the URL (above) and the router still works:
  // a tab, back, then the previous chapter.
  await tabs(iria).getByRole("link", { name: "Citas" }).click();
  await expect(iria).toHaveURL(new RegExp(`/books/${bookId}/quotes$`));
  await iria.goBack();
  await expect(iria).toHaveURL(new RegExp(`/books/${bookId}/notes/7$`));
  const shown = iria.locator("article").filter({ hasText: "Escrita desde o índice" }).filter({ visible: true });
  await expect(shown).toBeVisible();
  // Coming back doesn't flash it again.
  await expect(shown).not.toHaveAttribute("data-arrived");
  await iria.getByRole("link", { name: "Anterior: cap. 5" }).filter({ visible: true }).first().click();
  await expect(iria).toHaveURL(new RegExp(`/books/${bookId}/notes/5$`));
});

test("a note written on a chapter with more than 20 shows, past the first page", async () => {
  await iria.goto(url("/notes/5"));
  await expect(iria.getByText("20 de 21 notas")).toBeVisible();
  await iria.getByRole("button", { name: "Escribir una nota" }).click();
  await iria.getByLabel("Nueva nota").fill("A vinte e dous");
  await iria.getByRole("button", { name: "Publicar nota" }).click();
  await expect(iria).toHaveURL(new RegExp(`/notes/5$`));
  const note = iria.locator("article").filter({ hasText: "A vinte e dous" });
  await expect(note).toBeFocused();
  await expect(iria.getByText("22 de 22 notas").filter({ visible: true })).toBeVisible();
});

test("a reply notification opens the thread, also past the first 20", async () => {
  await brais.goto(url("/notes/5?n=40"));
  const thread = brais.locator("article").filter({ hasText: "A vinte e dous" });
  await thread.locator("summary", { hasText: "Responder" }).click();
  await thread.getByLabel("Tu respuesta").fill("Respondo á 22");
  await thread.getByRole("button", { name: "Publicar respuesta" }).click();
  // A reply stays where it was written.
  await expect(brais).toHaveURL(/\?n=40$/);
  await expect(brais.getByText("Respondo á 22").filter({ visible: true })).toBeVisible();

  await iria.goto("/es");
  await iria.getByRole("button", { name: /^Avisos/ }).click();
  await iria.getByRole("dialog").getByRole("link", { name: `Brais ha respondido a tu nota en «${title}»` }).click();
  await expect(iria).toHaveURL(new RegExp(`/books/${bookId}/notes/5$`));
  const opened = iria.locator("article").filter({ hasText: "A vinte e dous" });
  await expect(opened).toBeFocused();
  await expect(opened.getByText("Respondo á 22")).toBeVisible();
  // Named by its byline, and no "posted" message: she didn't write it now.
  await expect(opened).toHaveAccessibleName(/Iria/);
  await expect(iria.getByRole("status").filter({ hasText: "Nota publicada" })).toHaveCount(0);
});

test("?note= with a note you can't see there changes nothing", async () => {
  const ahead = await newNote(bookId, ids.iria, 9, "Spoiler do cap. 9");
  // Brais is at 6: the note at 9 is hidden; asked for on chapter 5's page
  // (or its own), the page is the same as without it.
  await brais.goto(url(`/notes/5?note=${ahead}`));
  await expect(brais.getByText("20 de 22 notas")).toBeVisible();
  await expect(brais.getByText("Spoiler do cap. 9")).toHaveCount(0);
  await brais.goto(url(`/notes/9?note=${ahead}`));
  await expect(brais.getByText("Lo que haya aquí lo verás cuando llegues.")).toBeVisible();
  await expect(brais.getByText("Spoiler do cap. 9")).toHaveCount(0);
  // A note of another chapter doesn't stretch this one either.
  const atTwo = await newNote(bookId, ids.brais, 2, "Outra no cap. 2");
  await brais.goto(url(`/notes/5?note=${atTwo}`));
  await expect(brais.getByText("20 de 22 notas")).toBeVisible();
});

test("Books reopens on the shelf you looked at last", async () => {
  const shelfTab = (name: string) =>
    iria.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name, exact: true }).filter({ visible: true });
  // The default pick isn't remembered: only a shelf she chose.
  await iria.goto("/es/books");
  await expect(shelfTab("Míos")).toHaveAttribute("aria-current", "page");
  await iria.waitForLoadState("networkidle");
  expect(await shelfCookie(iria)).toBeUndefined();
  // Iria reads a book, so Books would open on hers; she looks at the club's.
  await iria.goto("/es/books?tab=club");
  await expect(shelfTab("Club")).toHaveAttribute("aria-current", "page");
  await expect.poll(() => shelfCookie(iria)).toBe("club");
  await iria.goto(url());
  await iria.getByRole("link", { name: "Volver a los libros" }).click();
  await expect(iria).toHaveURL(/\/es\/books$/);
  await expect(shelfTab("Club")).toHaveAttribute("aria-current", "page");

  // And the other way round, also from the bottom navigation.
  await shelfTab("Míos").click();
  await expect(shelfTab("Míos")).toHaveAttribute("aria-current", "page");
  await expect.poll(() => shelfCookie(iria)).toBe("mine");
  await iria.goto(url("/characters"));
  await iria.getByRole("link", { name: "Volver a los libros" }).click();
  await expect(iria).toHaveURL(/\/es\/books$/);
  await expect(shelfTab("Míos")).toHaveAttribute("aria-current", "page");
  await iria.goto(url());
  await iria.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Libros" }).click();
  await expect(iria).toHaveURL(/\/es\/books$/);
  await expect(shelfTab("Míos")).toHaveAttribute("aria-current", "page");
});

test("a new book opens its page, with its meetup under the author once it has one", async () => {
  await iria.goto("/es/books/new");
  await iria.getByLabel("Título").fill("Unha quedada por vir");
  await iria.getByLabel("Autor/a").fill("Autora nova");
  await iria.getByLabel("Número de capítulos").fill("12");
  await iria.getByRole("button", { name: "Crear libro" }).click();
  await expect(iria).toHaveURL(/\/es\/books\/[0-9a-f-]{36}$/);
  const newId = iria.url().split("/").pop()!;
  made.books.push(newId);
  await expect(iria.getByRole("heading", { level: 1, name: "Unha quedada por vir" })).toBeVisible();
  // No meetup yet: no line.
  await expect(iria.getByText(/^Quedada:/).filter({ visible: true })).toHaveCount(0);

  // Where the meetup notifications lead, the meetup shows.
  await setMeeting(newId, "2027-01-29T20:00", "Café Moderno");
  await iria.reload();
  // (With its year while it isn't this year's.)
  const upcoming = iria.getByText(/^Quedada: viernes, 29 de enero( de 2027)?, 20:00 en Café Moderno$/);
  await expect(upcoming).toBeVisible();
  await expect(upcoming).not.toHaveClass(/text-muted-foreground/);

  // Once it's past it stays, as a record: muted, and with its year.
  await setMeeting(newId, "2025-03-14T19:00", "Café Moderno");
  await iria.reload();
  const past = iria.getByText("Quedada: viernes, 14 de marzo de 2025, 19:00 en Café Moderno", { exact: true });
  await expect(past).toBeVisible();
  await expect(past).toHaveClass(/text-muted-foreground/);
});

test("cancelling a vote goes back to Club, where votes hang from", async () => {
  const voteId = await newVotingVote("2031-05", [ids.iria, ids.brais]);
  made.votes.push(voteId);
  await iria.goto(`/es/votes/${voteId}`);
  await iria.locator("summary", { hasText: "Administrar la votación" }).click();
  await iria.locator("summary", { hasText: "Cancelar la votación" }).click();
  await iria.getByRole("button", { name: "Sí, cancelarla" }).click();
  await expect(iria).toHaveURL(/\/es\/club$/);
});
