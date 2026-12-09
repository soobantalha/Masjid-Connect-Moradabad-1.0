import { getMosques } from "@/lib/server-data";
import VisitorSettingsClient from "./settings-client";

export default async function VisitorSettingsPage() {
  const mosques = await getMosques();
  return <VisitorSettingsClient mosques={mosques} />;
}
