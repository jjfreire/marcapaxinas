// M4: member management. Admins make someone admin and back (one admin
// always remains) and remove members; anyone leaves from "Me". Removing
// is soft: the member loses access and leaves every list, but what they
// wrote stays under their name.

import { execFileSync } from "node:child_process";

import { expect, type Page, test } from "@playwright/test";

import { BASE_URL, clubCounts, emptyClub, ensureClub, newBook, newMember, newNote, setProgress } from "./fixtures";

test.describe.configure({ mode: "serial" });

let ana: Page;
let bea: Page;
let carlos: Page;
let beaId: string;
let carlosId: string;
let bookId: string;

// A member's row on the Club screen (not the nested rows of their books).
const row = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
const manage = (page: Page, name: string) => page.getByLabel(`Gestionar a ${name}`, { exact: true });
const adminLabel = (page: Page, name: string) => row(page, name).getByText("admin", { exact: true });

// Opens a member's "Gestionar" disclosure, unless it already is.
async function openManage(page: Page, name: string) {
  const summary = manage(page, name);
  const open = await summary.locator("xpath=..").evaluate((d) => (d as HTMLDetailsElement).open);
  if (!open) await summary.click();
}

// The hidden field naming the Server Action of the form whose text
// contains `marker`, as a browser without JavaScript would post it. Read
// from the server-rendered HTML: hydration drops those fields.
async function actionField(page: Page, marker: string) {
  const html = await (await page.request.get("/es/club")).text();
  const form = html.split("<form").find((f) => f.includes(marker));
  const name = form?.match(/name="(\$ACTION_ID_\w+)"/)?.[1];
  expect(name).toBeTruthy();
  return name as string;
}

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
  beaId = b.id;
  carlosId = c.id;
  bookId = await newBook("O lapis do carpinteiro", 10);
  await setProgress(a.id, bookId, 5);
  await setProgress(b.id, bookId, 3);
  await setProgress(c.id, bookId, 4);
  await newNote(bookId, c.id, 2, "Nota de Carlos sobre o cárcere");
});

test("an admin makes a member admin and turns them back into a member", async () => {
  await ana.goto("/es/club");
  await expect(adminLabel(ana, "Bea")).toHaveCount(0);
  // The controls wait behind "Gestionar", one per member.
  await expect(ana.getByRole("button", { name: "Hacer admin a Bea" })).toBeHidden();
  await openManage(ana, "Bea");
  await ana.getByRole("button", { name: "Hacer admin a Bea" }).click();
  await expect(adminLabel(ana, "Bea")).toBeVisible();
  await openManage(ana, "Bea");
  await ana.getByRole("button", { name: "Quitar el rol de admin a Bea" }).click();
  await expect(adminLabel(ana, "Bea")).toHaveCount(0);
});

test("the last admin can't be demoted; with another admin they can step down after confirming", async () => {
  // Ana is the only admin: nothing to manage on her own row, and she can't
  // remove herself here (that's "leave" in Me).
  await expect(manage(ana, "Ana")).toHaveCount(0);

  await openManage(ana, "Bea");
  await ana.getByRole("button", { name: "Hacer admin a Bea" }).click();
  await openManage(ana, "Ana");
  await expect(ana.getByLabel("Quitar del club a Ana", { exact: true })).toHaveCount(0);
  await ana.getByLabel("Quitar el rol de admin a Ana", { exact: true }).click();
  await expect(ana.getByText("Solo otra persona admin podrá devolverte el rol.", { exact: false })).toBeVisible();
  await ana.getByRole("button", { name: "Sí, quitarme el rol de admin" }).click();
  // Ana is a plain member now: no admin controls anywhere.
  await expect(ana.getByLabel(/^Gestionar a /)).toHaveCount(0);

  // Bea, now the only admin, gives the role back and steps down.
  await bea.goto("/es/club");
  await expect(manage(bea, "Bea")).toHaveCount(0);
  await openManage(bea, "Ana");
  await bea.getByRole("button", { name: "Hacer admin a Ana" }).click();
  await openManage(bea, "Bea");
  await bea.getByLabel("Quitar el rol de admin a Bea", { exact: true }).click();
  await bea.getByRole("button", { name: "Sí, quitarme el rol de admin" }).click();
  await expect(bea.getByLabel(/^Gestionar a /)).toHaveCount(0);
  await expect(adminLabel(bea, "Ana")).toBeVisible();
});

test("a forged request from a non-admin changes nothing", async () => {
  const roleField = await actionField(ana, 'aria-label="Hacer admin a Carlos"');
  const removeField = await actionField(ana, 'aria-label="Sí, quitar del club a Carlos"');
  const post = (page: Page, multipart: Record<string, string>) =>
    page.request.post("/es/club", { multipart, headers: { Origin: BASE_URL } });

  // Bea, not an admin, posts the forms straight to the server.
  await post(bea, { [roleField]: "", memberId: beaId, admin: "1" });
  await post(bea, { [removeField]: "", memberId: carlosId });
  await ana.goto("/es/club");
  await expect(adminLabel(ana, "Bea")).toHaveCount(0);
  await expect(row(ana, "Carlos")).toBeVisible();

  // The same request from an admin does go through.
  await post(ana, { [roleField]: "", memberId: carlosId, admin: "1" });
  await ana.goto("/es/club");
  await expect(adminLabel(ana, "Carlos")).toBeVisible();
  await post(ana, { [roleField]: "", memberId: carlosId, admin: "0" });
  await ana.goto("/es/club");
  await expect(adminLabel(ana, "Carlos")).toHaveCount(0);
});

test("removing a member logs them out and hides them, but keeps what they wrote", async () => {
  await carlos.goto("/es");
  await expect(carlos.getByRole("heading", { name: "Así se usa" })).toHaveCount(0);

  await ana.goto("/es/club");
  await openManage(ana, "Carlos");
  const confirm = ana.getByRole("button", { name: "Sí, quitar del club a Carlos" });
  await expect(confirm).toBeHidden();
  // "Cancelar" closes the confirmation.
  await ana.getByLabel("Quitar del club a Carlos", { exact: true }).click();
  await expect(confirm).toBeVisible();
  await ana.getByRole("button", { name: "Cancelar" }).click();
  await expect(confirm).toBeHidden();

  await ana.getByLabel("Quitar del club a Carlos", { exact: true }).click();
  await expect(
    ana.getByText("Carlos perderá el acceso desde todos sus dispositivos.", { exact: false }),
  ).toContainText("Podrá volver con el enlace de invitación, como alguien nuevo.");
  await confirm.click();
  await expect(row(ana, "Carlos")).toHaveCount(0);
  await expect(row(ana, "Bea")).toBeVisible();

  // His old session no longer works.
  await carlos.goto("/es");
  await expect(carlos.getByRole("heading", { name: "Así se usa" })).toBeVisible();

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
  await expect(bea.getByRole("heading", { name: "Salir del club", exact: true })).toBeVisible();
  const confirm = bea.getByRole("button", { name: "Sí, dejar el club" });
  await expect(confirm).toBeHidden();
  await bea.locator("summary", { hasText: "Dejar el club" }).click();
  await expect(bea.getByText("Perderás el acceso desde todos tus dispositivos.", { exact: false })).toBeVisible();
  // Bea isn't the only admin (she isn't one): no handover note.
  await expect(bea.getByText("pasará a serlo otra persona", { exact: false })).toHaveCount(0);
  await confirm.click();
  await expect(bea).toHaveURL(/\/es$/);
  await expect(bea.getByRole("heading", { name: "Así se usa" })).toBeVisible();

  await ana.goto("/es/club");
  await expect(row(ana, "Bea")).toHaveCount(0);
});

test("when the last admin leaves, someone else becomes admin; the only member can't leave", async ({ browser }) => {
  const dani = (await newMember(browser, "Dani", { avatar: "🐙" })).page;

  await ana.goto("/es/me");
  await ana.locator("summary", { hasText: "Dejar el club" }).click();
  await expect(
    ana.getByText("Eres la única persona que administra el club: si te vas, pasará a serlo otra persona, elegida al azar.", {
      exact: false,
    }),
  ).toBeVisible();
  await ana.getByRole("button", { name: "Sí, dejar el club" }).click();
  await expect(ana.getByRole("heading", { name: "Así se usa" })).toBeVisible();

  // Dani is the only one left, so the admin role went to him.
  await dani.goto("/es/club");
  await expect(adminLabel(dani, "Dani")).toBeVisible();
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

test("two admins removing each other at once leave one admin in the club", async ({ browser }) => {
  await emptyClub();
  const fer = (await newMember(browser, "Fer", { admin: true })).page;
  const gael = (await newMember(browser, "Gael", { admin: true })).page;
  for (const [page, other] of [
    [fer, "Gael"],
    [gael, "Fer"],
  ] as const) {
    await page.goto("/es/club");
    await openManage(page, other);
    await page.getByLabel(`Quitar del club a ${other}`, { exact: true }).click();
  }
  const confirms = [
    fer.getByRole("button", { name: "Sí, quitar del club a Gael" }),
    gael.getByRole("button", { name: "Sí, quitar del club a Fer" }),
  ];
  await Promise.all(confirms.map((c) => c.click()));
  // Both requests are done once each page has re-rendered: the winner's
  // without the other's row, the loser's as the invite screen.
  for (const c of confirms) await expect(c).toBeHidden();
  expect(await clubCounts()).toEqual({ members: 1, admins: 1 });
});

test("CLI login-link recovers an account and disambiguates duplicate names by id", async ({ browser }) => {
  await emptyClub();
  const removed = await newMember(browser, "Lucía", { avatar: "🐢" });
  await emptyClub(removed.id);
  const luciaA = await newMember(browser, "Lucía", { avatar: "🦊", admin: true });
  const luciaB = await newMember(browser, "Lucía", { avatar: "🐙" });

  const env = { ...process.env, DATABASE_URL: "file:./data/e2e.db" };
  let ambiguousStderr = "";
  let exitStatus = 0;
  try {
    execFileSync("node", ["scripts/login-link.mjs", "lucía"], { env, encoding: "utf8", stdio: "pipe" });
  } catch (err) {
    const e = err as { status?: number; stderr?: string };
    exitStatus = e.status ?? 0;
    ambiguousStderr = e.stderr ?? "";
  }
  expect(exitStatus).toBe(1);
  expect(ambiguousStderr).toContain(luciaA.id);
  expect(ambiguousStderr).toContain(luciaB.id);
  expect(ambiguousStderr).not.toContain(removed.id);

  const stdout = execFileSync("node", ["scripts/login-link.mjs", luciaA.id], { env, encoding: "utf8" });
  const path = stdout.match(/\/(?:gl|es|en)\/login\/\S+/)?.[0];
  expect(path).toBeTruthy();

  const fresh = await (await browser.newContext({ locale: "es-ES" })).newPage();
  await fresh.goto(path!);
  await expect(fresh.getByText("Vas a entrar como Lucía.")).toBeVisible();
  await fresh.getByRole("button", { name: "Entrar" }).click();
  await expect(fresh).toHaveURL(/\/es$/);
  await fresh.goto("/es/me");
  await expect(fresh.getByRole("heading", { name: "🦊 Lucía" })).toBeVisible();
});

test("logging out is last on Me, says what happens, and asks first", async ({ browser }) => {
  const { page } = await newMember(browser, "Xiana");
  await page.goto("/es/me");
  await expect(page.getByRole("heading", { name: "Cerrar sesión o salir del club" })).toBeVisible();
  await expect(page.getByText(/Se cerrará la sesión solo en este dispositivo/)).toBeVisible();
  const confirm = page.getByRole("button", { name: "Sí, cerrar sesión" });
  await expect(confirm).toBeHidden();
  await page.locator("summary", { hasText: "Cerrar sesión" }).click();
  await page.getByRole("button", { name: "Cancelar" }).first().click();
  await expect(confirm).toBeHidden();
  await page.locator("summary", { hasText: "Cerrar sesión" }).click();
  await confirm.click();
  await expect(page.getByRole("heading", { name: "Así se usa" })).toBeVisible();
});
