// M3: the shelf. Books belong to whoever reads them: members join a book
// to write in it, the Books screen splits books by month, and the Club
// screen shows where everyone is on this month's books.

import { expect, type Page, test } from "@playwright/test";

import { ensureClub, newBook, newMember, setProgress } from "./fixtures";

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
  await expect(brais.getByText("Apúntate para escribir notas, personajes y citas.")).toBeVisible();
  await expect(brais.getByLabel("Nueva nota")).toHaveCount(0);

  await brais.getByRole("button", { name: "Me apunto" }).click();
  await expect(brais.getByLabel("Nueva nota")).toBeVisible();

  await brais.getByRole("button", { name: "Dejar de leerlo" }).click();
  await expect(brais.getByRole("button", { name: "Me apunto" })).toBeVisible();
  await expect(brais.getByLabel("Nueva nota")).toHaveCount(0);
});

test("the Books screen splits books by month", async () => {
  await iria.goto("/es");
  await iria.getByRole("link", { name: "Libros", exact: true }).click();
  const section = (name: string) => iria.locator("section").filter({ has: iria.getByRole("heading", { name }) });
  await expect(section("En curso")).toContainText("Made in Galiza");
  await expect(section("En curso")).toContainText("1 lector");
  await expect(section("Próximos")).toContainText("Fariña");
  await expect(section("Leídos")).toContainText("Os Eoas");
  await expect(section("En curso")).not.toContainText("Fariña");
});

test("the Club screen shows where everyone is this month", async () => {
  await iria.getByRole("link", { name: "Club", exact: true }).click();
  await expect(iria.getByRole("listitem").filter({ hasText: "Iria" }).first()).toContainText("Made in Galiza");
  await expect(iria.getByRole("listitem").filter({ hasText: "Iria" }).first()).toContainText("cap. 4");
  await expect(iria.getByRole("listitem").filter({ hasText: "Brais" }).first()).toContainText(
    "No lee ningún libro de este mes.",
  );
});
