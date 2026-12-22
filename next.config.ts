import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // licence photos go through a server action; cap matches MAX_LICENCE_BYTES (4 MB) plus form overhead
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  partialPrefetching: true,
  // /docs reads markdown with fs at request time; ship those files in its serverless bundle
  outputFileTracingIncludes: { "/docs": ["./docs/**/*.md", "./*.md"] },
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
