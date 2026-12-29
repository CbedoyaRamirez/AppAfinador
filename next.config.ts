import type { NextConfig } from "next";

// Static SPA export: no server, audio never leaves the device (RNF-06, ADR-07).
const nextConfig: NextConfig = {
  output: "export",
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
