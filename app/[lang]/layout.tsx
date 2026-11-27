import { Suspense } from "react";

import { UnlockNoticeHost } from "@/components/unlock-notice";
import { locales } from "@/i18n/config";
import { getLocale } from "@/i18n";
import { appMetadata, appViewport, serif } from "@/lib/head";

import "../globals.css";

export const metadata = appMetadata;
export const viewport = appViewport;

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <html
      lang={await getLocale()}
      className={`${serif.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        {children}
        {/* One for every page: it outlives the form that saved progress. */}
        <Suspense fallback={null}>
          <UnlockNoticeHost />
        </Suspense>
      </body>
    </html>
  );
}
