import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Masjid Connect Moradabad",
  description: "Verified mosque information, prayer and Jamaat timings, events and announcements for Moradabad.",
};

export default function Manifest() {
  return Response.json({
    name: "Masjid Connect Moradabad",
    short_name: "Masjid Connect",
    description: "Connecting Mosques. Connecting Communities.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F7F5EF",
    theme_color: "#0C2923",
    orientation: "portrait-primary",
    lang: "en-IN",
    dir: "ltr",
    categories: ["lifestyle", "utilities"],
    icons: [
      { src: "/brand/mcm-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/brand/mcm-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
    shortcuts: [
      { name: "Mosque directory", url: "/mosques", icons: [{ src: "/brand/mcm-icon-192.png", sizes: "192x192" }] },
      { name: "Community events", url: "/events", icons: [{ src: "/brand/mcm-icon-192.png", sizes: "192x192" }] },
    ],
  });
}
