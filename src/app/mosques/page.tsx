import { getMosques } from "@/lib/server-data";
import DirectoryClient from "./directory-client";

export const revalidate = 60;

export default async function DirectoryPage() {
  const mosques = await getMosques();
  return <DirectoryClient mosques={mosques} />;
}
