import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Don't let `next dev` create or update an AGENTS.md file in the repo.
  agentRules: false,
  cacheComponents: true,
  // Dev server only: let phones and other devices on a home/office network
  // (e.g. http://192.168.0.20:3000) load the app. Has no effect in production.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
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
