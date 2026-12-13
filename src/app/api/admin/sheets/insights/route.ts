import { AccessError, requireSuperAdminAccess } from "@/lib/privileged-auth";
import { jsonResponse, serverErrorMessage } from "@/lib/http";
import {
  configuredMasterSpreadsheetId,
  isSheetsCredentialConfigured,
  readManagerUsersFromSheets,
  readMosquesFromSheets,
  readVisitorProfilesFromSheets,
  SheetsSyncError,
} from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Super-Admin-only reporting sourced directly from the restricted operational
 * workbook. This route does not use Firestore records for dashboard content.
 */
export async function GET() {
  try {
    await requireSuperAdminAccess();
    if (!isSheetsCredentialConfigured()) {
      throw new SheetsSyncError("Google Sheets server credentials are not configured.", 503);
    }
    if (!configuredMasterSpreadsheetId()) {
      throw new SheetsSyncError("Set GOOGLE_SHEETS_MASTER_SPREADSHEET_URL to the new private workbook.", 503);
    }
    const [visitorProfiles, managers, mosques] = await Promise.all([
      readVisitorProfilesFromSheets(5000, true),
      readManagerUsersFromSheets(5000, true),
      readMosquesFromSheets(5000, true),
    ]);
    return jsonResponse({
      source: "google-sheets",
      visitorProfiles,
      managers,
      mosques,
    });
  } catch (error) {
    if (error instanceof AccessError || error instanceof SheetsSyncError) {
      return jsonResponse({ error: error.message }, { status: error.status });
    }
    return jsonResponse({ error: serverErrorMessage(error, "Direct Sheets insights could not be loaded.") }, { status: 500 });
  }
}
