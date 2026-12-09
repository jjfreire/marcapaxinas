// M7: a page that fails to render shows the app's error page (decided
// 2026-12-09) in the member's language, with "try again" and a way home,
// never the error. A club time zone Intl can't read makes Home throw.

import { expect, test } from "@playwright/test";

import { clubTimeZone, newMember, setClubTimeZone } from "./fixtures";

test.describe.configure({ mode: "serial" });

test("a failing page shows the error page, and trying again recovers", async ({ browser }) => {
  const { page } = await newMember(browser, "Uxía erro");
  const zone = await clubTimeZone();
  try {
    await setClubTimeZone("Nowhere/Atlantis");
    await page.goto("/es");
    await expect(page.getByRole("heading", { level: 1, name: "Algo ha fallado" })).toBeVisible();
    await expect(page.getByText("No se pudo mostrar esta página. Inténtalo de nuevo en un momento.")).toBeVisible();
    await expect(page.getByText("Nowhere/Atlantis")).toBeHidden();
    await expect(page.getByRole("link", { name: "Ir al inicio" })).toHaveAttribute("href", "/es");

    await setClubTimeZone(zone);
    await page.getByRole("button", { name: "Volver a intentarlo" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Algo ha fallado" })).toBeHidden();
    await expect(page.getByRole("navigation").first()).toBeVisible();
  } finally {
    await setClubTimeZone(zone);
  }
});

test("the error page speaks the page's language", async ({ browser }) => {
  const { page } = await newMember(browser, "Brais erro");
  const zone = await clubTimeZone();
  try {
    await setClubTimeZone("Nowhere/Atlantis");
    await page.goto("/gl");
    await expect(page.getByRole("heading", { level: 1, name: "Algo fallou" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/en");
  } finally {
    await setClubTimeZone(zone);
  }
});
