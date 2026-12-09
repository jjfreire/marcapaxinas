import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets `pnpm dev -H 0.0.0.0` be tried from a phone on the home network.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  cacheComponents: true,
  poweredByHeader: false,
  // On every response. No script CSP: a nonce would make every page
  // dynamic, and nothing here renders HTML a member wrote.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Never inside someone else's frame (clickjacking the buttons).
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Invite and login links carry their code in the path: other
          // sites never see where a click came from.
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  partialPrefetching: true,
  experimental: {
    // app/global-not-found.tsx: the root layout is `[lang]`, so unmatched
    // URLs need a 404 that brings its own document.
    globalNotFound: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
