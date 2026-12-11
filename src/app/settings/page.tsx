import type { Metadata } from "next";
import { getMosques } from "@/lib/server-data";
import VisitorSettingsClient from "./settings-client";

export const metadata: Metadata = {
  title: "Visitor Settings",
  description: "Manage your language, appearance, favourite mosque and locally stored Masjid Connect preferences.",
  robots: { index: false, follow: false },
};

export default async function VisitorSettingsPage() {
  const mosques = await getMosques();
  return <VisitorSettingsClient mosques={mosques} />;
}
