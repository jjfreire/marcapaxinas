import { type NextRequest, NextResponse } from "next/server";

import { isLocale, LOCALE_COOKIE, negotiateLocale } from "@/i18n/config";

// Every page lives under /gl, /es or /en. Anything else is redirected to
// this device's language: the cookie set when the member picked one, or
// else the browser's.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isLocale(pathname.split("/")[1])) return;

  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(saved)
    ? saved
    : negotiateLocale(request.headers.get("accept-language"));
  request.nextUrl.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(request.nextUrl);
}

export const config = {
  // Skip Next.js internals and files with an extension (icons, manifest).
  matcher: ["/((?!_next/|.*\\..*).*)"],
};
