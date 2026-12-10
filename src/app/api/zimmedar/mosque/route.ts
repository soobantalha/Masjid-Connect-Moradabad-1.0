import { FieldValue } from "firebase-admin/firestore";
import { AccessError, requireActiveZimmedarAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { zimmedarMosqueUpdateSchema } from "@/lib/schemas";
import { refreshPublicPages } from "@/lib/revalidation";
import { serializeRecord } from "@/lib/server-records";
import { recordManagerActivityDirect, syncMosqueDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { uid, mosqueId, db, profile } = await requireActiveZimmedarAccess();
    const snap = await db.collection("mosques").doc(mosqueId).get();
    if (!snap.exists) return jsonResponse({ error: "Assigned mosque not found." }, { status: 404 });
    const mosque = serializeRecord({ id: snap.id, ...snap.data() });
    if (mosque.zimmedarId !== uid) {
      return jsonResponse({ error: "This mosque is not assigned to the signed-in account." }, { status: 403 });
    }
    return jsonResponse({ mosque });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse({ error: "The mosque profile could not be loaded." }, { status: 500 });
  }
}

/**
 * Updates only the safe public profile fields of the caller's assigned mosque.
 * Role, verification, active state, ID and Mosque Manager ownership cannot be changed.
 */
export async function PATCH(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin mosque updates are not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, db, profile } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarMosqueUpdateSchema);
    if (!body.success) return body.response;

    const mosqueRef = db.collection("mosques").doc(mosqueId);
    const result = await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(mosqueRef);
      if (!snap.exists) throw new AccessError("Assigned mosque not found.", 404);
      const existing = snap.data()!;
      if (existing.zimmedarId !== uid) {
        throw new AccessError("This mosque is not assigned to the signed-in account.", 403);
      }
      const updates: Record<string, unknown> = {};
      for (const key of Object.keys(body.data)) {
        const value = (body.data as Record<string, unknown>)[key];
        updates[key] = value == null ? FieldValue.delete() : value;
      }
      updates.updatedAt = FieldValue.serverTimestamp();
      updates.updatedBy = uid;
      transaction.set(mosqueRef, updates, { merge: true });
      transaction.set(db.collection("audit_logs").doc(), {
        actorId: uid,
        action: "mosque.profile_updated",
        targetType: "mosque",
        targetId: mosqueId,
        oldValues: Object.fromEntries(Object.keys(body.data).map((key) => [key, existing[key] ?? null])),
        newValues: body.data,
        createdAt: FieldValue.serverTimestamp(),
      });
      return { ...existing, ...body.data, id: mosqueId };
    });
    const saved = await mosqueRef.get();
    const sheetsSynced = await syncMosqueDirect(mosqueId);
    await recordManagerActivityDirect({
      actorId: uid,
      actorName: typeof profile?.displayName === "string" ? profile.displayName : undefined,
      mosqueId,
      action: "mosque.profile_updated",
      targetType: "mosque",
      targetId: mosqueId,
      details: { fields: Object.keys(body.data) },
    });

    refreshPublicPages(["/", "/mosques", `/mosques/${mosqueId}`]);
    return jsonResponse({
      success: true,
      sheetsSynced,
      mosque: serializeRecord({ id: mosqueId, ...(saved.exists ? saved.data() : result) }),
    });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Mosque profile update failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(
      { error: serverErrorMessage(error, "The mosque profile could not be updated.") },
      { status: 500 },
    );
  }
}
