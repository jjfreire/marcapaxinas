// M7: the invite link changes (decided 2026-12-09): on an admin's demand
// ("Cambiar el enlace", a neutral two-step action next to Copy and Share)
// and whenever someone is removed. The old link and INVITE_CODE then stop
// working; members keep their sessions.

import { expect, type Page, test } from "@playwright/test";

import { newMember } from "./fixtures";
import { E2E_INVITE_CODE } from "./server-env";

test.describe.configure({ mode: "serial" });

const link = (page: Page) => page.getByLabel("Enlace de invitación");
const codeOf = async (page: Page) => (await link(page).inputValue()).split("/join/")[1];

test("an admin changes the link: the old one stops working, the new one lets people in", async ({ browser }) => {
  const { page } = await newMember(browser, "Sabela admin", { admin: true });
  await page.goto("/es/club");
  const before = await codeOf(page);
  await page.getByRole("button", { name: "Copiar" }).click();
  await expect(page.getByRole("button", { name: "Copiado" })).toBeVisible();

  await page.getByText("Cambiar el enlace", { exact: true }).click();
  await expect(
    page.getByText("El enlace actual dejará de funcionar y tendrás uno nuevo para compartir. Quien ya está en el club sigue dentro."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sí, cambiar el enlace" }).click();
  await expect(link(page)).not.toHaveValue(new RegExp(`/join/${before}$`));
  const after = await codeOf(page);
  expect(after.length).toBeGreaterThanOrEqual(16);
  // A new link: its confirmation closed, and not yet copied.
  await expect(page.getByRole("button", { name: "Sí, cambiar el enlace" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Copiar" })).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/es/join/${before}`);
  await expect(visitor.getByText("Este enlace de invitación no es válido.")).toBeVisible();
  await visitor.goto(`/es/join/${E2E_INVITE_CODE}`);
  await expect(visitor.getByText("Este enlace de invitación no es válido.")).toBeVisible();
  await visitor.goto(`/es/join/${after}`);
  await expect(visitor.getByLabel("Tu nombre")).toBeVisible();

  // The admin is still in.
  await page.goto("/es/club");
  await expect(link(page)).toHaveValue(new RegExp(`/join/${after}$`));
});

test("removing a member changes the link", async ({ browser }) => {
  const { page } = await newMember(browser, "Sabela dúas", { admin: true });
  await newMember(browser, "Tomé fóra");
  await page.goto("/es/club");
  const before = await codeOf(page);

  await page.goto("/es/club/members");
  await page.getByLabel("Quitar del club a Tomé fóra", { exact: true }).click();
  await page.getByRole("button", { name: "Sí, quitar del club a Tomé fóra" }).click();
  await expect(page.getByLabel("Quitar del club a Tomé fóra", { exact: true })).toHaveCount(0);

  await page.goto("/es/club");
  await expect(link(page)).not.toHaveValue(new RegExp(`/join/${before}$`));
});
