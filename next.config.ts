import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";
const allowEmbeddedPreview =
  process.env.ALLOW_EMBEDDED_PREVIEW === "true" || !isProduction;

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  ...(isProduction
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
  // Arena's development preview is embedded from a different origin.
  ...(allowEmbeddedPreview
    ? [{ key: "Content-Security-Policy", value: "frame-ancestors *" }]
    : [{ key: "X-Frame-Options", value: "SAMEORIGIN" }]),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["firebase-admin", "googleapis"],
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        source: "/.well-known/assetlinks.json",
        headers: [
          { key: "Content-Type", value: "application/json" },
          { key: "Cache-Control", value: "public, max-age=3600" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/manager/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/zimmedar/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/zimmedar", destination: "/manager/login", permanent: false },
      { source: "/zimmedar/:path*", destination: "/manager/:path*", permanent: false },
    ];
  },
  async rewrites() {
    return [
      // English browser-facing API paths. The original route files remain the
      // implementation and stay reachable for existing integrations.
      { source: "/api/manager/:path*", destination: "/api/zimmedar/:path*" },
      { source: "/api/admin/manager-actions", destination: "/api/admin/zimmedar-actions" },
    ];
  },
};

export default nextConfig;
