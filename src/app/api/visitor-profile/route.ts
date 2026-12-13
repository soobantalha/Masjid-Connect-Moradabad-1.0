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
      saved: true,
      profile: {
        id: body.data.id,
        name: body.data.name,
        preferredMosqueId: body.data.preferredMosqueId ?? null,
        preferredMosqueName: body.data.preferredMosqueName ?? null,
      },
    });
  } catch (error) {
    const status = error instanceof SheetsSyncError ? error.status : 500;
    // Keep infrastructure details in server logs. Visitor-facing responses
    // never reveal workbook names, integration state or service credentials.
    console.error("Direct visitor profile write failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({
      success: false,
      saved: false,
      error: "We could not save your preferences online right now. They remain safe on this device.",
    }, { status });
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
    return jsonResponse({ success: true, saved: true, removed });
  } catch (error) {
    const status = error instanceof SheetsSyncError ? error.status : 500;
    return jsonResponse({
      success: false,
      saved: false,
      error: "Your online record could not be removed right now. Please try again later.",
    }, { status });
  }
}
