import type { Metadata, Viewport } from "next";
import { Literata } from "next/font/google";

import { locales } from "@/i18n/config";
import { getLocale } from "@/i18n";

import "../globals.css";

// DESIGN.md: one typeface, Literata, for everything (decided 2026-11-25).
const serif = Literata({ variable: "--font-literata", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "marcapaxinas",
  // Installed on iOS: opens standalone, named like the app. "default" keeps
  // the status bar opaque with dark text, above the page, on paper.
  appleWebApp: { capable: true, title: "marcapaxinas", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // Lets the page reach the screen edges; the header, home's sticky
  // headings, the book bar and the bottom nav pad by the safe-area insets.
  viewportFit: "cover",
  // DESIGN.md: paper, and night-paper for the night palette.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F3EEE3" },
    { media: "(prefers-color-scheme: dark)", color: "#14181F" },
  ],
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
