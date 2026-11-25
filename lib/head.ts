import type { Metadata, Viewport } from "next";
import { Literata } from "next/font/google";

// What every document's <head> shares: the root layout and the global
// 404 (which renders without that layout) both use it.

// DESIGN.md: one typeface, Literata, for everything (decided 2026-11-25).
export const serif = Literata({ variable: "--font-literata", subsets: ["latin"], style: ["normal", "italic"] });

export const appMetadata: Metadata = {
  title: "marcapaxinas",
  // Installed on iOS: opens standalone, named like the app. "default" keeps
  // the status bar opaque, in iOS's own system colour, above the page.
  appleWebApp: { capable: true, title: "marcapaxinas", statusBarStyle: "default" },
};

export const appViewport: Viewport = {
  // Lets the page reach the screen edges; the header, home's sticky
  // headings, the book bar and the bottom nav pad by the safe-area insets.
  viewportFit: "cover",
  // DESIGN.md: paper, and night-paper for the night palette.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F3EEE3" },
    { media: "(prefers-color-scheme: dark)", color: "#14181F" },
  ],
};
