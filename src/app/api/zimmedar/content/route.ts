import { requireActiveZimmedarAccess, AccessError } from "@/lib/privileged-auth";
import { jsonResponse } from "@/lib/http";
import { dateKeyInMoradabad } from "@/lib/prayer";
import { serializeRecord } from "@/lib/server-records";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Loads the signed-in Mosque Manager's assigned mosque and publishable records via
 * the Admin SDK. This keeps the portal usable even when browser Firestore
 * rules/indexes have not been deployed, while every result is scoped to the
 * server-derived mosqueId.
 */
export async function GET() {
  try {
    const { uid, mosqueId, db } = await requireActiveZimmedarAccess();
    const mosqueRef = db.collection("mosques").doc(mosqueId);
    const [mosqueSnap, eventSnap, announcementSnap, logSnap, scheduleSnap] = await Promise.all([
      mosqueRef.get(),
      db.collection("mosque_events").where("mosqueId", "==", mosqueId).limit(200).get(),
      db.collection("announcements").where("mosqueId", "==", mosqueId).limit(200).get(),
      db.collection("prayer_update_logs").where("mosqueId", "==", mosqueId).limit(200).get(),
      db.collection("prayer_times").doc(`${mosqueId}_${dateKeyInMoradabad()}`).get(),
    ]);

    if (!mosqueSnap.exists) {
      return jsonResponse({ error: "The assigned mosque record was not found. Contact the Super Admin." }, { status: 404 });
    }
    const mosque = serializeRecord({ id: mosqueSnap.id, ...mosqueSnap.data() });
    if (mosque.zimmedarId !== uid) {
      return jsonResponse({ error: "This mosque is not assigned to the signed-in account." }, { status: 403 });
    }
    const events = eventSnap.docs
      .map((doc) => serializeRecord({ id: doc.id, ...doc.data() }))
      .sort((a, b) => `${b.date ?? ""}${b.startTime ?? ""}`.localeCompare(`${a.date ?? ""}${a.startTime ?? ""}`));
    const announcements = announcementSnap.docs
      .map((doc) => serializeRecord({ id: doc.id, ...doc.data() }))
      .sort((a, b) => String(b.publishedAt ?? "").localeCompare(String(a.publishedAt ?? "")));
    const logs = logSnap.docs
      .map((doc) => {
        const log = serializeRecord({ id: doc.id, ...doc.data() });
        return {
          id: log.id,
          type: "Prayer timings",
          summary: "Azaan and Jamaat schedule updated",
          createdAt: log.createdAt,
          actor: log.updatedBy,
        };
      })
      .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
    const schedule = scheduleSnap.exists ? serializeRecord(scheduleSnap.data()) : null;

    return jsonResponse({ mosque, events, announcements, logs, timings: schedule?.timings ?? null });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Unable to load Mosque Manager content", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "Your assigned mosque records could not be loaded." }, { status: 500 });
  }
}
