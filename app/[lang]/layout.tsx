import type { Metadata } from "next";
import { Courier_Prime, Literata } from "next/font/google";

import { locales } from "@/i18n/config";
import { getLocale } from "@/i18n";

import "../globals.css";

// DESIGN.md: Literata for titles and reading text, Courier Prime for what
// would be typed or stamped on a library card (labels, positions, dates).
const serif = Literata({ variable: "--font-literata", subsets: ["latin"], style: ["normal", "italic"] });
const mono = Courier_Prime({ variable: "--font-courier", subsets: ["latin"], weight: ["400", "700"] });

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
      className={`${serif.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
