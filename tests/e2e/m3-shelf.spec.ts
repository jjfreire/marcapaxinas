// M3: the shelf. Books belong to whoever reads them: members join a book
// to write in it, the Books screen splits books by month, and the Club
// screen shows where everyone is on this month's books.

import { expect, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, newNote, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let current: string;
let brais: Page;
let iria: Page;

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  current = await newBook("Made in Galiza", 12);
  await newBook("Os Eoas", 30, { monthOffset: -1 });
  await newBook("Fariña", 18, { monthOffset: 1 });
  const b = await newMember(browser, "Brais", { avatar: "🐺" });
  const i = await newMember(browser, "Iria", { avatar: "🦊" });
  await setProgress(i.id, current, 4);
  [brais, iria] = [b.page, i.page];
});

test("only readers write; joining and leaving a book", async () => {
  await brais.goto(`/es/books/${current}`);
  await expect(brais.getByRole("heading", { name: "No estás leyendo este libro" })).toBeVisible();
  await expect(brais.getByLabel("Nueva nota")).toHaveCount(0);

  await brais.getByRole("button", { name: "Me apunto" }).click();
  await expect(brais.getByRole("button", { name: "Escribir una nota" })).toBeVisible();

  await brais.getByRole("button", { name: "Dejar de leerlo" }).click();
  await expect(brais.getByRole("button", { name: "Me apunto" })).toBeVisible();
  await expect(brais.getByLabel("Nueva nota")).toHaveCount(0);
});

test("the Books screen splits books by month", async () => {
  await iria.goto("/es");
  await iria.getByRole("link", { name: "Libros", exact: true }).click();
  // "My books" first: only the one Iria reads, stamped with how far she read.
  await expect(iria.getByRole("listitem").filter({ hasText: "Made in Galiza" })).toContainText("hasta cap. 4");
  // toBeHidden, not toHaveCount(0): Next keeps the page just left (home,
  // which names Fariña as the next book) hidden in the DOM.
  await expect(iria.getByText("Fariña")).toBeHidden();
  await iria.getByRole("navigation", { name: "Qué estantería ver" }).getByRole("link", { name: "Club", exact: true }).click();
  const section = (name: string) => iria.locator("section").filter({ has: iria.getByRole("heading", { name }) });
  await expect(section("En curso")).toContainText("Made in Galiza");
  await expect(section("Próximos")).toContainText("Nadie lo lee aún");
  await expect(section("Próximos")).toContainText("Fariña");
  await expect(section("En curso")).not.toContainText("Fariña");
  // Last month's book nobody read isn't a club reading: not on the
  // club's shelf (M6).
  await expect(section("Leídos en el club")).not.toContainText("Os Eoas");

  // A book's pages belong to Books in the bottom navigation. Wait for the
  // book page itself: "Libros" is marked on the shelf we came from too, so
  // checking it alone passes before the navigation ends, and the next test
  // would then grab the shelf's nav just as Next hides it.
  await iria.getByRole("link", { name: /Made in Galiza/ }).click();
  await expect(iria).toHaveURL(new RegExp(`/es/books/${current}$`));
  await expect(iria.getByRole("heading", { level: 1, name: "Made in Galiza" })).toBeVisible();
  await expect(iria.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Libros" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("the Club screen shows where everyone is this month", async () => {
  await iria.getByRole("link", { name: "Club", exact: true }).click();
  // One block per book of the month, with home's timeline; Brais left it.
  const book = iria.getByRole("article").filter({ has: iria.getByRole("link", { name: "Made in Galiza" }) });
  await expect(book.getByRole("img", { name: "Hasta dónde ha leído cada lector: Iria (tú), leído hasta el cap. 4" })).toBeVisible();
  await expect(iria.getByText(/^Este mes no leen: .*Brais/)).toBeVisible();
});

test("someone who doesn't read a book can choose to see all of it, with spoilers", async ({ browser }) => {
  const book = await newBook("Longa noite de pedra", 10);
  const reader = await newMember(browser, "Antía");
  const peeker = await newMember(browser, "Roi");
  await setProgress(reader.id, book, 10);
  await newNote(book, reader.id, 9, "O final é tremendo");
  const roi = peeker.page;
  const chapter9 = `/es/books/${book}/notes/9`;

  // Not reading: the choice, no tabs, nothing from the book.
  await roi.goto(chapter9);
  await expect(roi.getByRole("heading", { name: "No estás leyendo este libro" })).toBeVisible();
  await expect(roi.getByRole("link", { name: "Personajes" })).toHaveCount(0);
  await expect(roi.getByText("O final é tremendo")).toHaveCount(0);

  // Two steps: open the warning, then confirm.
  await roi.getByText("Ver todo, con spoilers").click();
  await expect(roi.getByText(/spoilers incluidos/)).toBeVisible();
  await roi.getByRole("button", { name: "Sí, enséñamelo todo" }).click();
  await expect(roi.getByText("Estás viendo todo el libro, con spoilers.")).toBeVisible();
  await expect(roi.getByText("O final é tremendo")).toBeVisible();
  // Seeing isn't writing, and it doesn't make Roi a reader.
  await expect(roi.getByLabel("Nueva nota")).toHaveCount(0);
  await roi.goto("/es/books");
  await expect(roi.getByRole("listitem").filter({ hasText: "Longa noite de pedra" })).toContainText("1 lector");

  // It's remembered, and can be undone.
  await roi.goto(chapter9);
  await expect(roi.getByText("O final é tremendo")).toBeVisible();
  await roi.getByRole("button", { name: "Volver a ocultar" }).click();
  await expect(roi.getByRole("heading", { name: "No estás leyendo este libro" })).toBeVisible();
  await expect(roi.getByText("O final é tremendo")).toHaveCount(0);

  // Joining puts Roi back behind his own progress.
  await roi.getByText("Ver todo, con spoilers").click();
  await roi.getByRole("button", { name: "Sí, enséñamelo todo" }).click();
  await expect(roi.getByText("O final é tremendo")).toBeVisible();
  await roi.getByRole("button", { name: "Me apunto" }).click();
  await expect(roi.getByText("Estás viendo todo el libro, con spoilers.")).toHaveCount(0);
  await expect(roi.getByText("O final é tremendo")).toHaveCount(0);
});
