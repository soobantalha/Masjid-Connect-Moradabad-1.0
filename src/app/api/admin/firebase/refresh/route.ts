import { AccessError, requireSuperAdminAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse } from "@/lib/http";
import { refreshPublicPages } from "@/lib/revalidation";
import { getMosques } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin cache actions are not allowed." }, { status: 403 });
  }
  try {
    await requireSuperAdminAccess();
    refreshPublicPages(["/", "/home", "/mosques", "/events", "/explore"]);
    const mosques = await getMosques();
    return jsonResponse({
      success: true,
      mosques: mosques.length,
      refreshedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse({ error: "Public data could not be refreshed." }, { status: 500 });
  }
}
