import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets `pnpm dev -H 0.0.0.0` be tried from a phone on the home network.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  cacheComponents: true,
  partialPrefetching: true,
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
