import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Cache Components on; Partial Prefetching off until auth-gated routes have
  // proper Suspense shells. Instant-nav validation was thrashing /home ↔ /sign-in.
  cacheComponents: true,
  partialPrefetching: false,
  experimental: {
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  // pg is Node-only; keep it external so Turbopack/webpack do not try to bundle it.
  serverExternalPackages: ["pg", "drizzle-orm", "sharp"],
  // Repo git root is CMS/; app lives in church-cms/. Widen Turbopack roots so
  // parent files (e.g. PRODUCT.md) are not "outside configured roots".
  turbopack: {
    root: path.join(__dirname, ".."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Phase B1 — YouTube lite embeds (nocookie) + thumbnails.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: [
              "frame-src 'self' https://www.youtube-nocookie.com",
              "img-src 'self' data: blob: https://i.ytimg.com https:",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

// Plugin typings can resolve a sibling Next version in the monorepo workspace.
export default withNextIntl(nextConfig) as typeof nextConfig;
