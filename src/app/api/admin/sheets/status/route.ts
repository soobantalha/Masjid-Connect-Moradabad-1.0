import { AccessError, requireAdminAccess } from "@/lib/privileged-auth";
import { canAdmin } from "@/lib/admin-permissions";
import { jsonResponse, serverErrorMessage } from "@/lib/http";
import { getSheetsStatus } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireAdminAccess();
    const allowed = canAdmin(actor.permissions, "view_reports", actor.isSuperAdmin)
      || canAdmin(actor.permissions, "manage_sheets", actor.isSuperAdmin);
    if (!allowed) throw new AccessError("Your admin role does not include reporting access.", 403);
    return jsonResponse(await getSheetsStatus());
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse({ error: serverErrorMessage(error, "Google Sheets status could not be loaded.") }, { status: 500 });
  }
}
