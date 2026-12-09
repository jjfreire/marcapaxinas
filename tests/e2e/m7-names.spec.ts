// M7: names are unique among members still in the club, ignoring case,
// accents and spaces (decided 2026-12-09).

import { expect, test } from "@playwright/test";

import { newMember } from "./fixtures";

test("joining with a name someone in the club has asks for another", async ({ browser }) => {
  await newMember(browser, "Ánxela");
  const page = await (await browser.newContext()).newPage();
  await page.goto("/es/join/test-invite");
  await page.getByLabel("Tu nombre").fill("  anxela ");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Ya hay alguien en el club con ese nombre. Añade una inicial o un apodo.")).toBeVisible();
  await expect(page).toHaveURL(/\/join\/test-invite$/);

  await page.getByLabel("Tu nombre").fill("Ánxela R.");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/es$/);
});
