// M7: former members (decided 2026-12-09). Whoever is removed or leaves
// stays named on what they wrote and is listed under "Antiguos miembros"
// in Club → Gestionar miembros, where an admin can delete them for good:
// the name and avatar go ("Antiguo miembro" from then on), the texts stay.

import { expect, type Page, test } from "@playwright/test";

import { newBook, newMember, newNote, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

const NAME = "Xoán Esquecido";
let rosalia: Page;
let xoan: Page;
let bookId: string;

const former = (page: Page) =>
  page.getByRole("region", { name: "Antiguos miembros" }).getByRole("listitem").filter({ hasText: NAME });

async function openBell(page: Page) {
  await page.goto("/es");
  await page.getByRole("button", { name: /^Avisos/ }).click();
  return page.getByRole("dialog");
}

test.beforeAll(async ({ browser }) => {
  const r = await newMember(browser, "Rosalía Fontes", { admin: true, avatar: "🌊" });
  const x = await newMember(browser, NAME, { avatar: "🦉" });
  rosalia = r.page;
  xoan = x.page;
  bookId = await newBook("Follas novas", 10);
  await setProgress(r.id, bookId, 5);
  await setProgress(x.id, bookId, 5);
  await newNote(bookId, r.id, 2, "Que vos pareceu o primeiro poema?");
});

test("a removed member is listed as former, still named on what they wrote", async () => {
  // Xoán replies to Rosalía's note: she hears of it, by name.
  await xoan.goto(`/es/books/${bookId}/notes/2`);
  const thread = xoan.locator("article").filter({ hasText: "Que vos pareceu o primeiro poema?" });
  await thread.locator("summary", { hasText: "Responder" }).click();
  await thread.getByLabel("Tu respuesta").fill("Doeume moito");
  await thread.locator('select[name="position"]').selectOption("2");
  await thread.getByRole("button", { name: "Publicar respuesta" }).click();
  await expect(xoan.getByText("Doeume moito").filter({ visible: true })).toBeVisible();
  const bell = await openBell(rosalia);
  await expect(bell.getByText(`${NAME} ha respondido a tu nota en «Follas novas»`)).toBeVisible();

  await rosalia.goto("/es/club/members");
  await expect(former(rosalia)).toHaveCount(0);
  await rosalia.getByLabel(`Quitar del club a ${NAME}`, { exact: true }).click();
  await rosalia.getByRole("button", { name: `Sí, quitar del club a ${NAME}` }).click();
  await expect(rosalia.getByLabel(`Quitar del club a ${NAME}`, { exact: true })).toHaveCount(0);
  await expect(former(rosalia)).toBeVisible();

  await rosalia.goto(`/es/books/${bookId}/notes/2`);
  await expect(rosalia.locator("article").filter({ hasText: "Doeume moito" })).toContainText(`🦉 ${NAME}`);
});

test("deleting a former member for good leaves their texts as a former member's", async () => {
  await rosalia.goto("/es/club/members");
  const confirm = rosalia.getByRole("button", { name: `Sí, borrar de verdad a ${NAME}` });
  await expect(confirm).toBeHidden();
  await rosalia.getByLabel(`Borrar de verdad a ${NAME}`, { exact: true }).click();
  await expect(
    former(rosalia).getByText(`Lo que escribió ${NAME} se queda, pero firmado como «Antiguo miembro»`, { exact: false }),
  ).toBeVisible();
  await confirm.click();
  await expect(former(rosalia)).toHaveCount(0);

  // The reply stays, signed "Antiguo miembro", with no name or avatar.
  await rosalia.goto(`/es/books/${bookId}/notes/2`);
  const reply = rosalia.locator("article").filter({ hasText: "Doeume moito" });
  await expect(reply).toContainText("Antiguo miembro");
  await expect(reply).not.toContainText(NAME);
  await expect(reply).not.toContainText("🦉");

  // So does the notice in Rosalía's bell.
  const bell = await openBell(rosalia);
  await expect(bell.getByText("Antiguo miembro ha respondido a tu nota en «Follas novas»")).toBeVisible();
  await expect(bell.getByText(NAME, { exact: false })).toHaveCount(0);

  // And his old session stays shut.
  await xoan.goto("/es");
  await expect(xoan.getByRole("heading", { name: "Así se usa" })).toBeVisible();
});
