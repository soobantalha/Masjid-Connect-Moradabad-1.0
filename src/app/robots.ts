import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";

/**
 * Public community content is crawlable. Private portals, APIs and
 * visitor-specific screens stay out of search results.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin", "/admin/",
        "/manager", "/manager/",
        "/zimmedar", "/zimmedar/",
        "/api", "/api/",
        "/settings", "/offline",
      ],
    },
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
    host: siteUrl.host,
  };
}
