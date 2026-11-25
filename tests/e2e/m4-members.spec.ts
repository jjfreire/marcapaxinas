// M4: member management. Admins make someone admin and back (one admin
// always remains) and remove members; anyone leaves from "Me". Removing
// is soft: the member loses access and leaves every list, but what they
// wrote stays under their name.

import { expect, type Page, test } from "@playwright/test";

import { emptyClub, ensureClub, newBook, newMember, newNote, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let ana: Page;
let bea: Page;
let carlos: Page;
let bookId: string;

// A member's row on the Club screen (not the nested rows of their books).
const row = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
const controls = (page: Page, name: string) => page.getByRole("group", { name: `Gestionar a ${name}` });

test.beforeAll(async ({ browser }) => {
  await ensureClub(10);
  // Earlier specs leave plenty of members and admins; this one needs to
  // know exactly who is in the club.
  await emptyClub();
  const a = await newMember(browser, "Ana", { admin: true, avatar: "🦊" });
  const b = await newMember(browser, "Bea", { avatar: "🐝" });
  const c = await newMember(browser, "Carlos", { avatar: "🐢" });
  ana = a.page;
  bea = b.page;
  carlos = c.page;
  bookId = await newBook("O lapis do carpinteiro", 10);
  await setProgress(a.id, bookId, 5);
  await setProgress(b.id, bookId, 3);
  await setProgress(c.id, bookId, 4);
  await newNote(bookId, c.id, 2, "Nota de Carlos sobre o cárcere");
});

test("an admin makes a member admin and turns them back into a member", async () => {
  await ana.goto("/es/club");
  await expect(row(ana, "Bea").getByText("admin", { exact: true })).toHaveCount(0);
  await controls(ana, "Bea").getByRole("button", { name: "Hacer admin" }).click();
  await expect(row(ana, "Bea").getByText("admin", { exact: true })).toBeVisible();
  await controls(ana, "Bea").getByRole("button", { name: "Quitar admin" }).click();
  await expect(row(ana, "Bea").getByText("admin", { exact: true })).toHaveCount(0);
  await expect(controls(ana, "Bea").getByRole("button", { name: "Hacer admin" })).toBeVisible();
});

test("the last admin can't be demoted; with another admin they can step down", async () => {
  // Ana is the only admin: nothing to manage on her own row, and she can't
  // remove herself here (that's "leave" in Me).
  await expect(controls(ana, "Ana")).toHaveCount(0);

  await controls(ana, "Bea").getByRole("button", { name: "Hacer admin" }).click();
  await expect(controls(ana, "Ana").getByRole("button", { name: "Quitar admin" })).toBeVisible();
  await expect(controls(ana, "Ana").getByText("Quitar del club")).toHaveCount(0);
  await controls(ana, "Ana").getByRole("button", { name: "Quitar admin" }).click();
  // Ana is a plain member now: no admin controls anywhere.
  await expect(ana.getByRole("group", { name: /^Gestionar a / })).toHaveCount(0);

  // Bea, now the only admin, gives the role back and steps down.
  await bea.goto("/es/club");
  await expect(controls(bea, "Bea")).toHaveCount(0);
  await controls(bea, "Ana").getByRole("button", { name: "Hacer admin" }).click();
  await controls(bea, "Bea").getByRole("button", { name: "Quitar admin" }).click();
  await expect(bea.getByRole("group", { name: /^Gestionar a / })).toHaveCount(0);
  await expect(row(bea, "Ana").getByText("admin", { exact: true })).toBeVisible();
});

test("removing a member logs them out and hides them, but keeps what they wrote", async () => {
  await carlos.goto("/es");
  await expect(carlos.getByRole("heading", { name: "Necesitas una invitación" })).toHaveCount(0);

  await ana.goto("/es/club");
  const manage = controls(ana, "Carlos");
  const confirm = manage.getByRole("button", { name: "Sí, quitar a Carlos" });
  await expect(confirm).toBeHidden();
  await manage.getByText("Quitar del club").click();
  await expect(manage).toContainText("Carlos perderá el acceso desde todos sus dispositivos.");
  await confirm.click();
  await expect(row(ana, "Carlos")).toHaveCount(0);
  await expect(row(ana, "Bea")).toBeVisible();

  // His old session no longer works.
  await carlos.goto("/es");
  await expect(carlos.getByRole("heading", { name: "Necesitas una invitación" })).toBeVisible();

  // Gone from the progress timeline on home and the "who picked it" choices.
  await ana.goto("/es");
  const card = ana.locator("article").filter({ has: ana.getByRole("heading", { name: "O lapis do carpinteiro" }) });
  await expect(card.getByRole("img", { name: "Por dónde vamos: Ana (tú), cap. 5; Bea, cap. 3" })).toBeVisible();
  await ana.goto("/es/books/new");
  await expect(ana.locator("#pickedBy option")).toHaveText(["Nadie en concreto", "🦊 Ana", "🐝 Bea"]);

  // His note is still there, under his name.
  await ana.goto(`/es/books/${bookId}/notes/2`);
  const note = ana.locator("article").filter({ hasText: "Nota de Carlos sobre o cárcere" });
  await expect(note).toBeVisible();
  await expect(note).toContainText("Carlos");
});

test("a member leaves the club from Me after confirming", async () => {
  await bea.goto("/es/me");
  const confirm = bea.getByRole("button", { name: "Sí, dejar el club" });
  await expect(confirm).toBeHidden();
  await bea.locator("summary", { hasText: "Dejar el club" }).click();
  await expect(bea.getByText("Perderás el acceso desde todos tus dispositivos.", { exact: false })).toBeVisible();
  // Bea isn't the only admin (she isn't one): no handover note.
  await expect(bea.getByText("pasará a administrarlo")).toHaveCount(0);
  await confirm.click();
  await expect(bea).toHaveURL(/\/es$/);
  await expect(bea.getByRole("heading", { name: "Necesitas una invitación" })).toBeVisible();

  await ana.goto("/es/club");
  await expect(row(ana, "Bea")).toHaveCount(0);
});

test("when the last admin leaves, someone else becomes admin; the only member can't leave", async ({ browser }) => {
  const dani = (await newMember(browser, "Dani", { avatar: "🐙" })).page;

  await ana.goto("/es/me");
  await ana.locator("summary", { hasText: "Dejar el club" }).click();
  await expect(
    ana.getByText("Como eres la única persona que administra el club, otra persona pasará a administrarlo, elegida al azar."),
  ).toBeVisible();
  await ana.getByRole("button", { name: "Sí, dejar el club" }).click();
  await expect(ana.getByRole("heading", { name: "Necesitas una invitación" })).toBeVisible();

  // Dani is the only one left, so the admin role went to him.
  await dani.goto("/es/club");
  await expect(row(dani, "Dani").getByText("admin", { exact: true })).toBeVisible();
  await expect(dani.getByRole("link", { name: "Ajustes del club" })).toBeVisible();

  await dani.goto("/es/me");
  await expect(dani.getByText("Eres la única persona del club, así que no puedes dejarlo.")).toBeVisible();
  await expect(dani.locator("summary", { hasText: "Dejar el club" })).toHaveCount(0);
});

test("a removed member's leftover session is refused", async ({ browser }) => {
  const eva = await newMember(browser, "Eva");
  await eva.page.goto("/es/me");
  await expect(eva.page.getByRole("heading", { name: "📚 Eva" })).toBeVisible();
  // Marked removed without deleting her session, which the app also does.
  await emptyClub(eva.id);
  await eva.page.goto("/es/me");
  await expect(eva.page.getByRole("heading", { name: "Necesitas una invitación" })).toBeVisible();
});
