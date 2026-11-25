import { cookies, headers } from "next/headers";

import { NotFoundView } from "@/components/not-found";
import { isLocale, LOCALE_COOKIE, negotiateLocale } from "@/i18n/config";
import { appMetadata, appViewport, serif } from "@/lib/head";

import "./globals.css";

// Any URL no route matches (/es/nope, /es/join without a code). It renders
// without the `[lang]` layout, so it brings the same head and styles. The
// URL isn't available here: the language is this device's, as the proxy
// picks it (the cookie, then the browser's).
export const metadata = appMetadata;
export const viewport = appViewport;
// The language comes from the request, and `<html lang>` needs it before
// anything streams: render the whole page per request.
export const instant = false;

export default async function GlobalNotFound() {
  const [jar, list] = await Promise.all([cookies(), headers()]);
  const saved = jar.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(saved) ? saved : negotiateLocale(list.get("accept-language"));
  return (
    <html lang={locale} className={`${serif.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <NotFoundView locale={locale} />
      </body>
    </html>
  );
}
