import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets `pnpm dev -H 0.0.0.0` be tried from a phone on the home network.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  cacheComponents: true,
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
