import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Loaded from node_modules at runtime instead of bundled: BullMQ reads its Lua scripts from disk.
  serverExternalPackages: ["bullmq", "ioredis"],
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
