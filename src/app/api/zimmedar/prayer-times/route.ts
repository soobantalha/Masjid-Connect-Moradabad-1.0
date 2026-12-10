import { cookies } from "next/headers";
import { FieldValue } from "firebase-admin/firestore";
import {
  getFirebaseAdminAuth,
  getFirebaseAdminDb,
  ZIMMEDAR_SESSION_COOKIE,
} from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { dateKeyInMoradabad } from "@/lib/prayer";
import { zimmedarPrayerTimesSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class PrayerError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) {
    return jsonResponse({ error: "Server-side Zimmedar verification is not configured." }, { status: 503 });
  }

  try {
    const session = (await cookies()).get(ZIMMEDAR_SESSION_COOKIE)?.value;
    if (!session) throw new PrayerError("Sign in again before publishing prayer times.", 401);
    const user = await auth.verifySessionCookie(session, true)
      .then(async (decoded) => auth.getUser(decoded.uid))
      .catch(() => null);
    if (!user) throw new PrayerError("Your Zimmedar session has expired. Sign in again.", 401);
    const mosqueId = user.customClaims?.mosqueId;
    if (
      user.disabled ||
      !user.emailVerified ||
      user.customClaims?.role !== "zimmedar" ||
      typeof mosqueId !== "string"
    ) {
      throw new PrayerError("Verified Zimmedar access is required.", 403);
    }

    const profile = await db.collection("users").doc(user.uid).get();
    const data = profile.data();
    if (
      !profile.exists ||
      data?.status !== "active" ||
      data?.role !== "zimmedar" ||
      data?.emailVerified !== true ||
      data?.mosqueId !== mosqueId
    ) {
      throw new PrayerError("This Zimmedar account is not active for the assigned mosque.", 403);
    }

    const body = await readJsonBody(request, zimmedarPrayerTimesSchema);
    if (!body.success) return body.response;

    const date = dateKeyInMoradabad();
    const scheduleId = `${mosqueId}_${date}`;
    const scheduleRef = db.collection("prayer_times").doc(scheduleId);
    const logRef = db.collection("prayer_update_logs").doc();
    const auditRef = db.collection("audit_logs").doc();
    const queueRef = db.collection("sheets_sync_queue").doc();

    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(scheduleRef);
      const oldValues = existing.exists ? existing.data()?.timings ?? null : null;
      const timings = body.data.timings;
      transaction.set(scheduleRef, {
        mosqueId,
        date,
        timings,
        source: "mosque-verified",
        updatedBy: user.uid,
        updatedByType: "zimmedar",
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: existing.exists ? existing.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(logRef, {
        mosqueId,
        date,
        oldValues,
        newValues: timings,
        updatedBy: user.uid,
        actorType: "zimmedar",
        status: "published",
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("mosques").doc(mosqueId), {
        lastPrayerUpdateAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(auditRef, {
        actorId: user.uid,
        action: "prayer_times.updated",
        targetType: "mosque",
        targetId: mosqueId,
        oldValues: oldValues ? { timings: oldValues } : null,
        newValues: { date, timings },
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(queueRef, {
        type: "prayer_update",
        mosqueId,
        status: "pending",
        attempts: 0,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    return jsonResponse({ success: true, scheduleId, mosqueId, date });
  } catch (error) {
    if (error instanceof PrayerError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Prayer-time publication failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "Prayer times could not be published." }, { status: 500 });
  }
}
