import { AccessError, requireSuperAdminAccess } from "@/lib/privileged-auth";
import { jsonResponse, serverErrorMessage } from "@/lib/http";
import { getSheetsStatus } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSuperAdminAccess();
    return jsonResponse(await getSheetsStatus());
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse({ error: serverErrorMessage(error, "Google Sheets status could not be loaded.") }, { status: 500 });
  }
}
