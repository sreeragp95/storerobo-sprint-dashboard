import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The watch AI step reads the PM's profile at run time (src/lib/watch/profile.ts).
  outputFileTracingIncludes: {
    "/*": ["./docs/storerobo-profile.md"],
    "/api/**": ["./docs/storerobo-profile.md"],
  },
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
