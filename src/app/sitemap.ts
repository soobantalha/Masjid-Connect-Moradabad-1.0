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
    "/ramzan",
    "/about",
    "/contact",
    "/privacy",
    "/terms",
    "/advertising-disclosure",
  ];
  const daily = new Set(["", "/home", "/explore", "/mosques"]);
  const priority: Record<string, number> = {
    "": 1,
    "/home": 0.9,
    "/explore": 0.9,
    "/mosques": 0.9,
    "/ramzan": 0.7,
    "/events": 0.7,
  };
  return [
    ...staticRoutes.map((path) => ({
      url: new URL(path, siteUrl).toString(),
      lastModified: now,
      changeFrequency: daily.has(path) ? ("daily" as const) : ("monthly" as const),
      priority: priority[path] ?? 0.5,
    })),
    ...mosques.map((mosque) => ({
      url: new URL(`/mosques/${mosque.id}`, siteUrl).toString(),
      lastModified: mosque.updatedAt ? new Date(mosque.updatedAt) : now,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
  ];
}
