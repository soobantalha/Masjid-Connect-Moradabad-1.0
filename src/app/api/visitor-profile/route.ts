import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminDb } from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { visitorProfileDeleteSchema, visitorProfileSchema } from "@/lib/schemas";
import { syncVisitorProfilesToSheets } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin profile sync is not allowed." }, { status: 403 });
  }
  const db = getFirebaseAdminDb();
  if (!db) {
    return jsonResponse({ error: "Private visitor profile sync is not configured on the server." }, { status: 503 });
  }
  const body = await readJsonBody(request, visitorProfileSchema);
  if (!body.success) return body.response;

  let preferredMosqueName: string | null = null;
  if (body.data.preferredMosqueId) {
    const mosque = await db.collection("mosques").doc(body.data.preferredMosqueId).get();
    if (mosque.exists && mosque.data()?.active === true && mosque.data()?.verified === true) {
      preferredMosqueName = typeof mosque.data()?.name === "string" ? mosque.data()?.name : null;
    } else {
      return jsonResponse({ error: "Select a verified mosque or leave the preference empty." }, { status: 400 });
    }
  }

  const profile = {
    name: body.data.name,
    preferredMosqueId: body.data.preferredMosqueId ?? null,
    preferredMosqueName,
    locale: body.data.locale,
    consentToSheets: true,
    source: "web-welcome",
    updatedAt: FieldValue.serverTimestamp(),
  };
  const profileRef = db.collection("visitor_profiles").doc(body.data.id);
  const existing = await profileRef.get();
  await profileRef.set({
    ...profile,
    createdAt: existing.exists ? existing.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
  }, { merge: true });

  const sheetsSynced = await syncVisitorProfilesToSheets();
  await db.collection("sheets_sync_queue").doc(`visitor-${body.data.id}`).set({
    type: "visitor_profile",
    visitorProfileId: body.data.id,
    status: sheetsSynced ? "completed" : "pending",
    attempts: sheetsSynced ? 1 : 0,
    updatedAt: FieldValue.serverTimestamp(),
    createdAt: existing.exists ? existing.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
  }, { merge: true });

  return jsonResponse({
    success: true,
    sheetsSynced,
    profile: {
      id: body.data.id,
      name: body.data.name,
      preferredMosqueId: body.data.preferredMosqueId ?? null,
      preferredMosqueName,
    },
  });
}

/**
 * Removes the optional server copy when the visitor uses the same browser
 * profile that created it. Public browsing never depends on this record.
 */
export async function DELETE(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin profile deletion is not allowed." }, { status: 403 });
  }
  const db = getFirebaseAdminDb();
  if (!db) return jsonResponse({ error: "Private visitor profile sync is not configured on the server." }, { status: 503 });
  const body = await readJsonBody(request, visitorProfileDeleteSchema);
  if (!body.success) return body.response;

  const profileRef = db.collection("visitor_profiles").doc(body.data.id);
  const existing = await profileRef.get();
  if (existing.exists) {
    await profileRef.delete();
    await db.collection("sheets_sync_queue").doc(`visitor-${body.data.id}`).delete();
    const sheetsSynced = await syncVisitorProfilesToSheets();
    await db.collection("audit_logs").add({
      actorId: "visitor-local-profile",
      action: "visitor_profile.deleted",
      targetType: "visitor_profile",
      targetId: body.data.id,
      newValues: { requestedBy: "local-browser-profile" },
      createdAt: FieldValue.serverTimestamp(),
    });
    return jsonResponse({ success: true, sheetsSynced });
  }
  return jsonResponse({ success: true, sheetsSynced: false, alreadyAbsent: true });
}
