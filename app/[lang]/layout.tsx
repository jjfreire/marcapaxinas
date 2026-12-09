import { locales } from "@/i18n/config";
import { ErrorCopyProvider } from "@/components/error-copy";
import { getDictionary, getLocale } from "@/i18n";
import { appMetadata, appViewport, serif } from "@/lib/head";

import "../globals.css";

export const metadata = appMetadata;
export const viewport = appViewport;

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const [locale, dict] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <html
      lang={locale}
      className={`${serif.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">
        <ErrorCopyProvider copy={dict.errorPage}>{children}</ErrorCopyProvider>
      </body>
    </html>
  );
}
