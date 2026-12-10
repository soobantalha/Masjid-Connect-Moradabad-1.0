import { FieldValue } from "firebase-admin/firestore";
import { AccessError, requireActiveZimmedarAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { dateKeyInMoradabad } from "@/lib/prayer";
import { refreshPublicPages } from "@/lib/revalidation";
import { zimmedarPrayerTimesSchema } from "@/lib/schemas";
import { recordManagerActivityDirect, syncMosqueDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  try {
    const { uid, mosqueId, db, profile } = await requireActiveZimmedarAccess();
    const body = await readJsonBody(request, zimmedarPrayerTimesSchema);
    if (!body.success) return body.response;

    const date = dateKeyInMoradabad();
    const scheduleId = `${mosqueId}_${date}`;
    const scheduleRef = db.collection("prayer_times").doc(scheduleId);
    const logRef = db.collection("prayer_update_logs").doc();
    const auditRef = db.collection("audit_logs").doc();

    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(scheduleRef);
      const oldValues = existing.exists ? existing.data()?.timings ?? null : null;
      const timings = body.data.timings;
      transaction.set(scheduleRef, {
        mosqueId,
        date,
        timings,
        source: "mosque-verified",
        updatedBy: uid,
        updatedByType: "zimmedar",
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: existing.exists ? existing.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(logRef, {
        mosqueId,
        date,
        oldValues,
        newValues: timings,
        updatedBy: uid,
        actorType: "zimmedar",
        status: "published",
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("mosques").doc(mosqueId), {
        lastPrayerUpdateAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(auditRef, {
        actorId: uid,
        action: "prayer_times.updated",
        targetType: "mosque",
        targetId: mosqueId,
        oldValues: oldValues ? { timings: oldValues } : null,
        newValues: { date, timings },
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    const sheetsSynced = await syncMosqueDirect(mosqueId);
    await recordManagerActivityDirect({
      actorId: uid,
      actorName: typeof profile?.displayName === "string" ? profile.displayName : undefined,
      mosqueId,
      action: "prayer_times.updated",
      targetType: "mosque",
      targetId: mosqueId,
      details: { date },
    });
    refreshPublicPages(["/", "/mosques", `/mosques/${mosqueId}`]);
    return jsonResponse({ success: true, sheetsSynced, scheduleId, mosqueId, date });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Prayer-time publication failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(
      { error: serverErrorMessage(error, "Prayer times could not be published.") },
      { status: 500 },
    );
  }
}
