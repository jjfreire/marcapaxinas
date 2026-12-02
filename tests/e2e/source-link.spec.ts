// The source code link (AGPL-3.0 §13): on the public landing and on Me,
// pointing at SOURCE_URL.

import { expect, test } from "@playwright/test";

import { SOURCE_URL } from "../../lib/source";
import { newMember } from "./fixtures";

test("the public landing links to the source code", async ({ page }) => {
  await page.goto("/es");
  const link = page.locator("main footer").getByRole("link", { name: "Código fuente" });
  await expect(link).toHaveAttribute("href", SOURCE_URL);
  await expect(link).toHaveAttribute("rel", "noopener");

  await page.goto("/gl");
  await expect(page.getByRole("link", { name: "Código fonte" })).toHaveAttribute("href", SOURCE_URL);
  await page.goto("/en");
  await expect(page.getByRole("link", { name: "Source code" })).toHaveAttribute("href", SOURCE_URL);
});

test("Me shows the version and links to the source code", async ({ browser }) => {
  const { page } = await newMember(browser, "Lía fonte");
  await page.goto("/es/me");
  const footer = page.locator("main footer");
  await expect(footer.getByText(/^marcapaxinas \d+\.\d+\.\d+$/)).toBeVisible();
  await expect(footer.getByText("Software libre (AGPL)")).toBeVisible();
  const link = footer.getByRole("link", { name: "Código fuente" });
  await expect(link).toHaveAttribute("href", SOURCE_URL);
  await expect(link).toHaveAttribute("rel", "noopener");
  // A touch target: at least 44px tall.
  expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
});
