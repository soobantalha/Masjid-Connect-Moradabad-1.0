import { AccessError, requireAdminAccess } from "@/lib/privileged-auth";
import { canAdmin, type AdminPermission } from "@/lib/admin-permissions";
import { jsonResponse, serverErrorMessage } from "@/lib/http";
import { serializeRecord } from "@/lib/server-records";
import { readAnnouncementsFromSheets, readMosqueEventsFromSheets, readVisitorProfilesFromSheets } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;

function newest(rows: Row[], field: string) {
  return rows.sort((a, b) => String(b[field] ?? "").localeCompare(String(a[field] ?? "")));
}

/**
 * Loads the Super Admin workspace through the verified server session. This is
 * deliberately independent of browser Firestore rules/indexes, so a rules
 * deployment cannot make the administration UI appear empty or break writes.
 */
export async function GET() {
  try {
    const actor = await requireAdminAccess();
    const { db } = actor;
    const can = (permission: AdminPermission) => canAdmin(actor.permissions, permission, actor.isSuperAdmin);
    const empty = { rows: [] as Row[], error: null as string | null };

    async function read(collection: string, limit: number) {
      try {
        const snap = await db.collection(collection).limit(limit).get();
        const rows = snap.docs.map((doc) => serializeRecord({ id: doc.id, ...doc.data() }) as Row);
        return { rows, error: null as string | null };
      } catch (error) {
        console.error(`Unable to load admin collection ${collection}`, error instanceof Error ? error.message : "unknown error");
        return {
          rows: [] as Row[],
          error: serverErrorMessage(error, `The ${collection} records could not be loaded.`),
        };
      }
    }

    const canReadMosques = can("manage_mosques") || can("verify_mosques") || can("manage_content") || can("manage_prayers") || can("view_reports");
    const canReadContent = can("manage_content") || can("view_reports");
    const [mosques, prayerTimes, requests, managers, mosqueEvents, globalEvents, announcements, notifications, audit, visitorProfiles] = await Promise.all([
      canReadMosques ? read("mosques", 1000) : empty,
      canReadMosques ? read("prayer_times", 5000) : empty,
      can("verify_mosques") ? read("zimmedar_requests", 500) : empty,
      actor.isSuperAdmin ? read("users", 5000) : empty,
      canReadContent
        ? readMosqueEventsFromSheets({ includeAll: true }).then((rows) => ({ rows: rows as unknown as Row[], error: null }))
        : empty,
      canReadContent ? read("global_events", 500) : empty,
      canReadContent
        ? readAnnouncementsFromSheets({ includeAll: true }).then((rows) => ({ rows: rows as unknown as Row[], error: null }))
        : empty,
      can("manage_notifications") || can("view_reports") ? read("notification_logs", 300) : empty,
      actor.isSuperAdmin ? read("audit_logs", 500) : empty,
      actor.isSuperAdmin
        ? readVisitorProfilesFromSheets(1000).then((rows) => ({ rows: rows as unknown as Row[], error: null }))
        : empty,
    ]);

    const prayerSchedules: Record<string, Row> = {};
    for (const row of prayerTimes.rows) {
      const mosqueId = typeof row.mosqueId === "string" ? row.mosqueId : "";
      if (!mosqueId || !row.timings) continue;
      const previous = prayerSchedules[mosqueId];
      const previousKey = previous ? `${String(previous.date ?? "")}|${String(previous.updatedAt ?? "")}` : "";
      const nextKey = `${String(row.date ?? "")}|${String(row.updatedAt ?? "")}`;
      if (!previous || nextKey.localeCompare(previousKey) > 0) {
        prayerSchedules[mosqueId] = {
          mosqueId,
          date: String(row.date ?? ""),
          timings: row.timings,
          source: row.source === "mosque-verified" ? "mosque-verified" : "calculated-estimate",
          updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
          updatedByName: typeof row.updatedByName === "string" ? row.updatedByName : null,
        };
      }
    }

    let settings: Row = {};
    let settingsError: string | null = null;
    try {
      const snap = await db.collection("admin_settings").doc("global").get();
      if (snap.exists) settings = serializeRecord(snap.data()) as Row;
    } catch (error) {
      settingsError = serverErrorMessage(error, "Global settings could not be loaded.");
    }

    const errors = Object.fromEntries(
      [
        ["mosques", mosques.error],
        ["prayerTimes", prayerTimes.error],
        ["requests", requests.error],
        ["managers", managers.error],
        ["mosqueEvents", mosqueEvents.error],
        ["globalEvents", globalEvents.error],
        ["announcements", announcements.error],
        ["notifications", notifications.error],
        ["audit", audit.error],
        ["settings", settingsError],
        ["visitorProfiles", visitorProfiles.error],
      ].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );

    return jsonResponse({
      actor: {
        uid: actor.uid,
        email: actor.email,
        displayName: actor.displayName,
        role: actor.role,
        permissions: actor.permissions,
        isSuperAdmin: actor.isSuperAdmin,
      },
      mosques: mosques.rows.sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""))),
      prayerSchedules,
      requests: newest(requests.rows, "createdAt"),
      managers: managers.rows
        .filter((row) => row.role === "zimmedar")
        .sort((a, b) => String(a.displayName ?? "").localeCompare(String(b.displayName ?? ""))),
      mosqueEvents: newest(mosqueEvents.rows, "date"),
      globalEvents: newest(globalEvents.rows, "date"),
      announcements: newest(announcements.rows, "publishedAt"),
      notifications: newest(notifications.rows, "createdAt"),
      audit: newest(audit.rows, "createdAt"),
      visitorProfiles: newest(visitorProfiles.rows, "createdAt"),
      settings,
      errors,
    });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Unable to load Super Admin data", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(
      { error: serverErrorMessage(error, "Super Admin records could not be loaded.") },
      { status: 500 },
    );
  }
}
