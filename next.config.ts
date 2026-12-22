import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // licence photos go through a server action; cap matches MAX_LICENCE_BYTES (4 MB) plus form overhead
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  partialPrefetching: true,
  // no script CSP: it would need nonces for Next inline scripts, Pusher and Leaflet
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
      ],
    }];
  },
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
