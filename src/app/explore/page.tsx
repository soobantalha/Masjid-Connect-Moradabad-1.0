import type { Metadata } from "next";
import { getMosques } from "@/lib/server-data";
import DirectoryClient from "@/app/mosques/directory-client";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Explore mosques",
  description: "Explore verified mosques, prayer and Jamaat schedules, facilities, events and directions across Moradabad.",
  alternates: { canonical: "/explore" },
};

export default async function ExplorePage() {
  const mosques = await getMosques();
  return <DirectoryClient mosques={mosques} variant="explore" />;
}