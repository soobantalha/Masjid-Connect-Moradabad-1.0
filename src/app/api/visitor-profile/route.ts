import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { visitorProfileDeleteSchema, visitorProfileSchema } from "@/lib/schemas";
import {
  deleteVisitorProfileFromSheets,
  SheetsSyncError,
  writeVisitorProfileDirect,
} from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Stores the compulsory visitor name and favourite mosque directly in the
 * private Google Sheet. This route deliberately has no Firestore dependency:
 * visitor profiles, favourites and their reporting rows are Sheets-only.
 */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin profile sync is not allowed." }, { status: 403 });
  }
  const body = await readJsonBody(request, visitorProfileSchema);
  if (!body.success) return body.response;

  try {
    const result = await writeVisitorProfileDirect({
      id: body.data.id,
      name: body.data.name,
      preferredMosqueId: body.data.preferredMosqueId ?? "",
      preferredMosqueName: body.data.preferredMosqueName ?? null,
      locale: body.data.locale,
      source: "web-entry",
    });
    return jsonResponse({
      success: true,
      sheetsSynced: true,
      profile: {
        id: body.data.id,
        name: body.data.name,
        preferredMosqueId: body.data.preferredMosqueId ?? null,
        preferredMosqueName: body.data.preferredMosqueName ?? null,
      },
      destination: { tab: result.tab, row: result.row },
    });
  } catch (error) {
    const status = error instanceof SheetsSyncError ? error.status : 500;
    const message = error instanceof Error
      ? error.message
      : "The visitor Google Sheet could not be reached.";
    console.error("Direct visitor Sheet write failed", message);
    return jsonResponse({ success: false, sheetsSynced: false, error: message }, { status });
  }
}

/** Removes the visitor's Sheets row without touching any Firestore record. */
export async function DELETE(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin profile deletion is not allowed." }, { status: 403 });
  }
  const body = await readJsonBody(request, visitorProfileDeleteSchema);
  if (!body.success) return body.response;
  try {
    const removed = await deleteVisitorProfileFromSheets(body.data.id);
    return jsonResponse({ success: true, sheetsSynced: true, removed });
  } catch (error) {
    const status = error instanceof SheetsSyncError ? error.status : 500;
    return jsonResponse({
      success: false,
      sheetsSynced: false,
      error: error instanceof Error ? error.message : "The visitor Sheet row could not be removed.",
    }, { status });
  }
}
