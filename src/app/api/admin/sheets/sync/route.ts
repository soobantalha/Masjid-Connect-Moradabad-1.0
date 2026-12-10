import { AccessError, requireAdminAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse, serverErrorMessage } from "@/lib/http";
import { SheetsSyncError, syncGoogleSheets } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin synchronization requests are not allowed." }, { status: 403 });
  }
  try {
    const actor = await requireAdminAccess("manage_sheets");
    const result = await syncGoogleSheets(actor.uid, actor);
    return jsonResponse(result, { status: result.success ? 200 : 502 });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    if (error instanceof SheetsSyncError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Google Sheets sync failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: serverErrorMessage(error, "Google Sheets synchronization failed.") }, { status: 500 });
  }
}
