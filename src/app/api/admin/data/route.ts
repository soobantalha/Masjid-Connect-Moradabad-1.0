import { AccessError, requireSuperAdminAccess } from "@/lib/privileged-auth";
import { jsonResponse, serverErrorMessage } from "@/lib/http";
import { serializeRecord } from "@/lib/server-records";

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
    const { db } = await requireSuperAdminAccess();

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

    const [mosques, requests, mosqueEvents, globalEvents, announcements, notifications, audit] = await Promise.all([
      read("mosques", 1000),
      read("zimmedar_requests", 500),
      read("mosque_events", 500),
      read("global_events", 500),
      read("announcements", 500),
      read("notification_logs", 300),
      read("audit_logs", 500),
    ]);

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
        ["requests", requests.error],
        ["mosqueEvents", mosqueEvents.error],
        ["globalEvents", globalEvents.error],
        ["announcements", announcements.error],
        ["notifications", notifications.error],
        ["audit", audit.error],
        ["settings", settingsError],
      ].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );

    return jsonResponse({
      mosques: mosques.rows.sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""))),
      requests: newest(requests.rows, "createdAt"),
      mosqueEvents: newest(mosqueEvents.rows, "date"),
      globalEvents: newest(globalEvents.rows, "date"),
      announcements: newest(announcements.rows, "publishedAt"),
      notifications: newest(notifications.rows, "createdAt"),
      audit: newest(audit.rows, "createdAt"),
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
