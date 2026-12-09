// M1: join with the invite link, set up the club, add the book of the
// month, mark progress, log in on another device, switch language.

import { type Browser, expect, type Page, test } from "@playwright/test";

import { E2E_INVITE_CODE } from "./server-env";

test.describe.configure({ mode: "serial" });

const INVITE = `/es/join/${E2E_INVITE_CODE}`;

async function joinAs(browser: Browser, name: string, avatarIndex = 0): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(INVITE);
  await page.getByLabel("Tu nombre").fill(name);
  await page.locator('input[name="avatar"]').nth(avatarIndex).check({ force: true });
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es$/);
  return page;
}

test("without a session the public landing explains the invite-only club; bad invites are rejected", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/es$/);
  await expect(page.getByRole("heading", { name: "Así se usa" })).toBeVisible();
  await expect(page.getByText("Club privado. Necesitas una invitación para entrar.")).toBeVisible();

  await page.getByRole("link", { name: "Galego" }).click();
  await expect(page).toHaveURL(/\/gl$/);
  await expect(page.getByText("Software libre para clubs de lectura entre amigos.")).toBeVisible();

  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();

  await page.goto("/es/join/wrong-code");
  await expect(page.getByText("Este enlace de invitación no es válido.")).toBeVisible();
});

test("the first member creates the club and is its admin", async ({ page }) => {
  await page.goto(INVITE);
  await expect(page.getByRole("heading", { name: "Crea el club" })).toBeVisible();
  await page.getByLabel("Nombre del club").fill("Os do martes");
  await page.getByLabel("Tu nombre").fill("Fabián");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL(/\/es$/);
  await expect(page.getByRole("link", { name: "Os do martes" })).toBeVisible();
  await expect(page.getByText("Todavía no hay ningún libro.")).toBeVisible();

  // Club settings: chapters by default; change the edit window.
  await page.getByRole("link", { name: "Club", exact: true }).click();
  await page.getByRole("link", { name: "Ajustes del club" }).click();
  await expect(page.getByLabel("Cómo marcamos el progreso")).toHaveValue("chapter");
  await page.getByLabel("Minutos para editar una nota después de publicarla").fill("15");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();

  // The book of the month.
  await page.getByRole("link", { name: "Inicio" }).click();
  await page.getByRole("link", { name: "Añade el primer libro" }).click();
  await page.getByLabel("Título").fill("O lapis do carpinteiro");
  await page.getByLabel("Autor/a").fill("Manuel Rivas");
  await page.getByLabel("Número de capítulos").fill("20");
  await page.getByLabel("Lo elige").selectOption({ label: "📚 Fabián" });
  await page.getByLabel("Fecha y hora de la quedada (opcional)").fill("2027-01-29T20:00");
  // The native picker speaks the phone's language; the app writes it out.
  await expect(page.getByLabel("Fecha y hora de la quedada (opcional)")).toHaveAccessibleDescription("Quedada: viernes, 29 de enero, 20:00");
  await expect(page.getByText("Quedada: viernes, 29 de enero, 20:00", { exact: true })).toBeVisible();
  await page.getByLabel("Lugar de la quedada (opcional)").fill("Casa de Ana");
  await page.getByRole("button", { name: "Crear libro" }).click();

  // Creating a book opens it, with its meetup under the author.
  await expect(page).toHaveURL(/\/es\/books\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "O lapis do carpinteiro" })).toBeVisible();
  await expect(page.getByText(/^Quedada: viernes, 29 de enero( de 2027)?, 20:00 en Casa de Ana$/)).toBeVisible();
  await page.goto("/es");
  // Adding a book makes you one of its readers: it's already among your
  // readings, with nothing to join.
  await expect(page.getByRole("heading", { name: "O lapis do carpinteiro" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Me apunto" })).toHaveCount(0);
  await expect(page.getByText("Lo eligió Fabián")).toBeVisible();
  await expect(page.getByText(/Quedada: viernes, 29 de enero.*20:00 en Casa de Ana/)).toBeVisible();
});

test("other members join, aren't admins, and mark their progress", async ({ browser }) => {
  const ana = await joinAs(browser, "Ana", 1);
  await expect(ana.getByRole("heading", { name: "O lapis do carpinteiro" })).toBeVisible();
  // Everyone sees the Club screen; only admins get to its settings.
  await ana.getByRole("link", { name: "Club", exact: true }).click();
  await expect(ana.getByRole("listitem").filter({ hasText: "Fabián" })).toContainText("admin");
  await expect(ana.getByRole("link", { name: "Ajustes del club" })).toHaveCount(0);
  await ana.goto("/es/club/settings");
  await expect(ana.getByText("Solo quien administra el club puede hacer esto.")).toBeVisible();

  await ana.goto("/es");
  await expect(ana.getByText("1 lector")).toBeVisible();
  await ana.getByRole("button", { name: "Me apunto" }).click();
  // It asks for the last chapter finished (2026-12-02): a bookmark at the
  // start of ch. 8 means 7, and the last option says it's the whole book.
  const progress = ana.getByLabel("¿Qué capítulo terminaste?");
  await expect(progress).toHaveAccessibleDescription("Si tu marcapáginas está al inicio del cap. 6, elige el 5.");
  const options = progress.locator("option");
  await expect(options.first()).toHaveText("Ninguno todavía");
  await expect(options.nth(1)).toHaveText("Cap. 1");
  await expect(options.last()).toHaveText(/^Cap\. \d+ \(el último: libro terminado\)$/);
  await progress.selectOption("7");
  await ana.getByRole("button", { name: "Guardar" }).click();
  // The timeline lists the book's readers and where each one is.
  await expect(ana.getByRole("img", { name: "Hasta dónde ha leído cada lector: Ana (tú), leído hasta el cap. 7; Fabián, sin empezar" })).toBeVisible();
});

test("a one-time link logs in on another device, only once", async ({ browser }) => {
  const ana = await joinAs(browser, "Ana bis", 2);
  await ana.goto("/es/me");
  await ana.getByRole("button", { name: "Generar enlace" }).click();
  const link = await ana.locator("input[readonly]").inputValue();
  expect(link).toMatch(/\/es\/login\/[\w-]{20,}$/);

  const phone = await (await browser.newContext()).newPage();
  await phone.goto(link);
  await expect(phone.getByText("Vas a entrar como Ana bis.")).toBeVisible();
  await phone.getByRole("button", { name: "Entrar" }).click();
  await expect(phone).toHaveURL(/\/es$/);
  await expect(phone.getByRole("heading", { name: "O lapis do carpinteiro" })).toBeVisible();

  const thief = await (await browser.newContext()).newPage();
  await thief.goto(link);
  await expect(thief.getByText(/Este enlace ha caducado o ya se usó/)).toBeVisible();
});

test("switching language changes the UI and is remembered on the device", async ({ browser }) => {
  const xan = await joinAs(browser, "Xan", 3);
  await xan.goto("/es/me");
  await xan.getByRole("button", { name: "Galego" }).click();
  await expect(xan).toHaveURL(/\/gl\/me$/);
  await expect(xan.getByText("Entrar desde outro dispositivo", { exact: true })).toBeVisible();

  await xan.goto("/");
  await expect(xan).toHaveURL(/\/gl$/);
  await xan.getByRole("button", { name: "Apúntome" }).click();
  await expect(xan.getByText("Que capítulo remataches?")).toBeVisible();
  await expect(xan.getByText(/Quedada: venres, 29 de xaneiro/)).toBeVisible();
});
