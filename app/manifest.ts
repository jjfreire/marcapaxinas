import type { MetadataRoute } from "next";

// The installed app. The name is never translated. `/` redirects to the
// device's language (proxy.ts), so the app opens on the member's home.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "marcapaxinas",
    short_name: "marcapaxinas",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // DESIGN.md: paper.
    background_color: "#F3EEE3",
    theme_color: "#F3EEE3",
    // Drawn from app/icon.svg by scripts/icons.mjs.
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
