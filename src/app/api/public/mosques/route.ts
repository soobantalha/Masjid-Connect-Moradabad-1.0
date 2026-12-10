import { getMosques } from "@/lib/server-data";
import { jsonResponse } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const mosques = await getMosques();
  return jsonResponse({
    mosques: mosques.map((mosque) => ({
      id: mosque.id,
      name: mosque.name,
      locality: mosque.locality,
    })),
  });
}
