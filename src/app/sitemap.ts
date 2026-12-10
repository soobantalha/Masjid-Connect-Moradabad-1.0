import type { MetadataRoute } from "next";
import { getMosques } from "@/lib/server-data";
import { siteUrl } from "@/lib/env";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const mosques = await getMosques();
  const now = new Date();
  const staticRoutes = [
    "",
    "/home",
    "/explore",
    "/mosques",
    "/events",
    "/about",
    "/settings",
    "/privacy",
    "/terms",
    "/advertising-disclosure",
  ];
  return [
    ...staticRoutes.map((path) => ({
      url: new URL(path, siteUrl).toString(),
      lastModified: now,
      changeFrequency: path === "" || path === "/explore" || path === "/mosques" ? ("daily" as const) : ("monthly" as const),
      priority: path === "" ? 1 : path === "/explore" || path === "/mosques" ? 0.9 : 0.5,
    })),
    ...mosques.map((mosque) => ({
      url: new URL(`/mosques/${mosque.id}`, siteUrl).toString(),
      lastModified: mosque.updatedAt ? new Date(mosque.updatedAt) : now,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];
}
