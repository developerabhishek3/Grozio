import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Firebase phone authentication supports local testing through 127.0.0.1.
  allowedDevOrigins: ["127.0.0.1"],
  // Every page in this app depends on per-request session/language cookies,
  // so we render dynamically instead of using Cache Components.
  cacheComponents: false,
  serverExternalPackages: ["pg", "@prisma/client", "sharp", "web-push"],
  experimental: {
    // Phone camera proof photos are often 2–8 MB; the default 1 MB limit 500s the rider page.
    serverActions: { bodySizeLimit: "12mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,PUT,PATCH,DELETE,OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Authorization, Content-Type, X-Lang, X-Loc, X-Client" },
          { key: "Access-Control-Max-Age", value: "86400" },
        ],
      },
      ...[
        "admin", "subadmin", "vendor", "delivery", "account", "orders",
        "checkout", "cart", "login", "search", "invoice", "forbidden", "api",
      ].flatMap((path) =>
        [`/${path}`, `/${path}/:path*`].map((source) => ({
          source,
          headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
        })),
      ),
    ];
  },
};

export default nextConfig;
