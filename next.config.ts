import type { NextConfig } from "next";

const allowEmbeddedPreview = process.env.ALLOW_EMBEDDED_PREVIEW === "true" || process.env.NODE_ENV !== "production";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Arena's development preview is embedded from a different origin. Production
  // builds keep SAMEORIGIN unless ALLOW_EMBEDDED_PREVIEW is explicitly enabled.
  ...(allowEmbeddedPreview
    ? [{ key: "Content-Security-Policy", value: "frame-ancestors *" }]
    : [{ key: "X-Frame-Options", value: "SAMEORIGIN" }]),
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(self), notifications=(self)" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["firebase-admin"],
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
