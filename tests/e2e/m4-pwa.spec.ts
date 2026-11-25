// M4: installable PWA. The manifest and icons are served as they are (the
// proxy only redirects pages to a language), and every page links them.

import { expect, test } from "@playwright/test";

import { BASE_URL } from "./fixtures";

test("the manifest describes the installed app", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  const manifest = await res.json();
  expect(manifest).toMatchObject({
    name: "marcapaxinas",
    short_name: "marcapaxinas",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F3EEE3",
  });
  const purposes = manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`);
  expect(purposes).toEqual(
    expect.arrayContaining(["192x192 any", "512x512 any", "192x192 maskable", "512x512 maskable"]),
  );

  for (const icon of manifest.icons) {
    const img = await request.get(icon.src, { maxRedirects: 0 });
    expect(img.status(), icon.src).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/png");
  }
});

test("pages link the manifest and icons, which are served without redirecting", async ({ page, request }) => {
  // The page someone without a session lands on.
  await page.goto("/es");
  const head = page.locator("head");
  const hrefs = {
    manifest: await head.locator('link[rel="manifest"]').getAttribute("href"),
    svg: await head.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute("href"),
    apple: await head.locator('link[rel="apple-touch-icon"]').getAttribute("href"),
    favicon: "/favicon.ico",
  };
  await expect(head.locator('meta[name="theme-color"]')).toHaveCount(2);
  await expect(head.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  await expect(head.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "marcapaxinas");

  const types = { manifest: "application/manifest+json", svg: "image/svg+xml", apple: "image/png", favicon: "image/x-icon" };
  for (const [key, href] of Object.entries(hrefs)) {
    expect(href, key).toBeTruthy();
    const res = await request.get(href!, { maxRedirects: 0 });
    expect(res.status(), href!).toBe(200);
    expect(res.headers()["content-type"], href!).toContain(types[key as keyof typeof types]);
  }

  // Pages still go to the device's language.
  const root = await request.get(`${BASE_URL}/`, { maxRedirects: 0, headers: { "accept-language": "gl" } });
  expect(root.status()).toBe(307);
  expect(root.headers().location).toMatch(/\/gl$/);
});

// Someone in the installed app who reaches a page that doesn't exist sees
// it in the app's look, in their language, with a way home.
test("pages that don't exist keep the app's head and lead home", async ({ browser }) => {
  for (const [path, locale, title, home, href] of [
    ["/es/nope", "es-ES", "No está aquí", "Ir al inicio", "/es"],
    ["/es/join", "es-ES", "No está aquí", "Ir al inicio", "/es"],
    ["/gl/libros/nada", "gl-ES", "Non está aquí", "Ir ao inicio", "/gl"],
    ["/en/nope", "en-GB", "Not here", "Go to home", "/en"],
  ] as const) {
    const context = await browser.newContext({ locale });
    const page = await context.newPage();
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
    await expect(page.locator("html"), path).toHaveAttribute("lang", href.slice(1));
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveText(title);
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "marcapaxinas");
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
    await expect(page.getByRole("link", { name: home })).toHaveAttribute("href", href);
    await context.close();
  }
});
