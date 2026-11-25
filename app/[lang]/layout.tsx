import type { Metadata } from "next";
import { Literata } from "next/font/google";

import { locales } from "@/i18n/config";
import { getLocale } from "@/i18n";

import "../globals.css";

// DESIGN.md: one typeface, Literata, for everything (decided 2026-11-25).
const serif = Literata({ variable: "--font-literata", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "marcapaxinas",
};

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <html
      lang={await getLocale()}
      className={`${serif.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
