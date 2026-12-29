import type { NextConfig } from "next";

// Sub-path deployments (GitHub Pages: /AppAfinador); empty locally (ARCHITECTURE §8).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/+$/, "") ?? "";

// Static SPA export: no server, audio never leaves the device (RNF-06, ADR-07).
const nextConfig: NextConfig = {
  output: "export",
  ...(basePath ? { basePath } : {}),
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
