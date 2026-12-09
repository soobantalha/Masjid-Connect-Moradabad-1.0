import { onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { auth as googleAuthApi, sheets, type sheets_v4 } from "googleapis/build/src/apis/sheets";
import { drive } from "googleapis/build/src/apis/drive";
import { audit, cleanString, db, FieldValue, requireSuperAdmin, Timestamp } from "./lib/admin";

const MASTER_NAMES = ["MASTER_MASJID", "ZIMMEDAR_USERS", "VISITORS", "PRAYER_LOGS", "VERIFICATION", "EVENTS", "NOTIFICATIONS", "AUDIT_LOGS", "MONTHLY_REPORTS", "MOSQUE_ANALYTICS", "AD_REVENUE_REPORTS"] as const;
type MasterName = typeof MASTER_NAMES[number];

function googleAuth() {
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const scopes = ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive.file"];
  if (json) {
    const credentials = JSON.parse(json);
    if (credentials.private_key) credentials.private_key = credentials.private_key.replace(/\\n/g, "\n");
    return new googleAuthApi.GoogleAuth({ credentials, scopes });
  }
  return new googleAuthApi.GoogleAuth({ scopes });
}

let cachedSheets: sheets_v4.Sheets | null = null;
function sheetsClient() {
  if (!cachedSheets) cachedSheets = sheets({ version: "v4", auth: googleAuth() });
  return cachedSheets;
}

function sleep(ms: number) { return new Promise((resolve) => setTimeout(resolve, ms)); }
async function withRetry<T>(operation: () => Promise<T>, attempts = 4): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { return await operation(); } catch (error) {
      lastError = error;
      const status = (error as { code?: number; response?: { status?: number } }).code ?? (error as { response?: { status?: number } }).response?.status;
      if (![429, 500, 502, 503, 504].includes(Number(status)) || attempt === attempts - 1) break;
      await sleep(2 ** attempt * 1000 + Math.floor(Math.random() * 350));
    }
  }
  throw lastError;
}

function cell(value: unknown): string | number | boolean {
  if (value == null) return "";
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === "object" && "toDate" in value && typeof value.toDate === "function") return value.toDate().toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "string") {
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
    return safe.slice(0, 45000);
  }
  return typeof value === "number" || typeof value === "boolean" ? value : String(value);
}

function rowsFrom(docs: FirebaseFirestore.QueryDocumentSnapshot[], columns: string[]) {
  return docs.map((doc) => columns.map((column) => cell(column === "id" ? doc.id : doc.data()[column])));
}

async function ensureSpreadsheet(title: string, registryRef: FirebaseFirestore.DocumentReference, field = "spreadsheetId") {
  const registry = await registryRef.get();
  const existing = registry.data()?.[field];
  if (existing) return existing as string;
  const response = await withRetry(() => sheetsClient().spreadsheets.create({ requestBody: { properties: { title } } }));
  const spreadsheetId = response.data.spreadsheetId;
  if (!spreadsheetId) throw new Error(`Google did not return a spreadsheet ID for ${title}.`);
  await registryRef.set({ [field]: spreadsheetId, title, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  const admins = (process.env.SUPER_ADMIN_BOOTSTRAP_EMAILS ?? "").split(",").map((email) => email.trim()).filter(Boolean);
  for (const email of admins) {
    await withRetry(() => drive({ version: "v3", auth: googleAuth() }).permissions.create({ fileId: spreadsheetId, sendNotificationEmail: false, requestBody: { type: "user", role: "writer", emailAddress: email } }));
  }
  return spreadsheetId;
}

async function ensureTab(spreadsheetId: string, title: string, headers: string[], rowCount = 1000) {
  const metadata = await withRetry(() => sheetsClient().spreadsheets.get({ spreadsheetId, fields: "sheets.properties(sheetId,title,gridProperties)" }));
  const existing = metadata.data.sheets?.find((sheet) => sheet.properties?.title === title);
  const requiredRows = Math.max(1000, rowCount + 10);
  const requiredColumns = Math.max(10, headers.length + 2);
  if (!existing) {
    await withRetry(() => sheetsClient().spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title, gridProperties: { rowCount: requiredRows, columnCount: requiredColumns } } } }] } }));
  } else if ((existing.properties?.gridProperties?.rowCount ?? 0) < requiredRows || (existing.properties?.gridProperties?.columnCount ?? 0) < requiredColumns) {
    await withRetry(() => sheetsClient().spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ updateSheetProperties: { properties: { sheetId: existing.properties?.sheetId, gridProperties: { rowCount: requiredRows, columnCount: requiredColumns } }, fields: "gridProperties(rowCount,columnCount)" } }] } }));
  }
  if (headers.length) {
    await withRetry(() => sheetsClient().spreadsheets.values.update({ spreadsheetId, range: `'${title.replace(/'/g, "''")}'!A1`, valueInputOption: "RAW", requestBody: { values: [headers] } }));
  }
}

async function writeTable(spreadsheetId: string, title: string, headers: string[], rows: (string | number | boolean)[][]) {
  await ensureTab(spreadsheetId, title, headers, rows.length);
  const escaped = title.replace(/'/g, "''");
  await withRetry(() => sheetsClient().spreadsheets.values.clear({ spreadsheetId, range: `'${escaped}'!A2:ZZ100000`, requestBody: {} }));
  if (!rows.length) return;
  const range = `'${escaped}'!A2`;
  await withRetry(() => sheetsClient().spreadsheets.values.update({ spreadsheetId, range, valueInputOption: "RAW", requestBody: { values: rows } }));
}

async function masterData(name: MasterName): Promise<{ headers: string[]; rows: (string | number | boolean)[][] }> {
  switch (name) {
    case "MASTER_MASJID": {
      const docs = (await db.collection("mosques").orderBy("name").limit(5000).get()).docs;
      const headers = ["id", "name", "address", "locality", "city", "state", "postalCode", "phone", "latitude", "longitude", "verified", "active", "zimmedarId", "updatedAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "ZIMMEDAR_USERS": {
      const docs = (await db.collection("users").limit(5000).get()).docs;
      const headers = ["id", "displayName", "email", "emailVerified", "authProvider", "mobilePrivate", "role", "status", "mosqueId", "approvedAt", "nextVerificationAt", "updatedAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "VISITORS": {
      const docs = (await db.collection("visitor_analytics").orderBy("date", "desc").limit(400).get()).docs;
      const headers = ["date", "totalEvents", "uniqueInstallations", "events", "updatedAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "PRAYER_LOGS": {
      const docs = (await db.collection("prayer_update_logs").orderBy("createdAt", "desc").limit(5000).get()).docs;
      const headers = ["id", "mosqueId", "date", "oldValues", "newValues", "updatedBy", "actorType", "status", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "VERIFICATION": {
      const docs = (await db.collection("zimmedar_requests").orderBy("createdAt", "desc").limit(5000).get()).docs;
      const headers = ["id", "fullName", "email", "emailVerified", "authProvider", "mobilePrivate", "mosqueName", "mosqueAddress", "position", "status", "reviewedBy", "reviewedAt", "mosqueId", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "EVENTS": {
      const [mosque, global] = await Promise.all([db.collection("mosque_events").limit(5000).get(), db.collection("global_events").limit(5000).get()]);
      const headers = ["type", "id", "title", "description", "date", "startTime", "endTime", "venue", "mosqueId", "city", "status", "updatedAt"];
      return { headers, rows: [
        ...mosque.docs.map((doc) => headers.map((key) => cell(key === "type" ? "mosque" : key === "id" ? doc.id : doc.data()[key]))),
        ...global.docs.map((doc) => headers.map((key) => cell(key === "type" ? "global" : key === "id" ? doc.id : doc.data()[key]))),
      ] };
    }
    case "NOTIFICATIONS": {
      const docs = (await db.collection("notification_logs").orderBy("createdAt", "desc").limit(5000).get()).docs;
      const headers = ["id", "title", "body", "audience", "targetId", "topic", "priority", "status", "messageId", "error", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "AUDIT_LOGS": {
      const docs = (await db.collection("audit_logs").orderBy("createdAt", "desc").limit(5000).get()).docs;
      const headers = ["id", "actorId", "action", "targetType", "targetId", "oldValues", "newValues", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "MOSQUE_ANALYTICS": {
      const docs = (await db.collection("mosques").limit(5000).get()).docs;
      const headers = ["id", "name", "verified", "active", "reliabilityStatus", "daysSincePrayerUpdate", "lastPrayerUpdateAt", "zimmedarId"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "MONTHLY_REPORTS": {
      const month = new Date().toISOString().slice(0, 7);
      const [mosques, requests, logs, events] = await Promise.all([
        db.collection("mosques").count().get(),
        db.collection("zimmedar_requests").where("status", "==", "pending").count().get(),
        db.collection("prayer_update_logs").count().get(),
        db.collection("mosque_events").count().get(),
      ]);
      const headers = ["month", "mosques", "pendingVerifications", "prayerUpdates", "mosqueEvents", "generatedAt"];
      return { headers, rows: [[month, mosques.data().count, requests.data().count, logs.data().count, events.data().count, new Date().toISOString()]] };
    }
    case "AD_REVENUE_REPORTS": {
      const docs = (await db.collection("notification_logs").where("audience", "==", "advertising-report").limit(100).get()).docs;
      const headers = ["id", "status", "note", "createdAt"];
      return { headers, rows: docs.length ? rowsFrom(docs, headers) : [["not-connected", "No approved advertising account", "Revenue is populated only after real AdSense reporting is connected.", new Date().toISOString()]] };
    }
  }
}

async function ensureMosqueWorkbook(mosqueId: string) {
  const mosqueSnap = await db.collection("mosques").doc(mosqueId).get();
  if (!mosqueSnap.exists) throw new Error(`Mosque ${mosqueId} not found.`);
  const mosque = mosqueSnap.data()!;
  const registryRef = db.collection("mosque_sheets").doc(mosqueId);
  const spreadsheetId = await ensureSpreadsheet(`MCM_${mosqueId}_${mosque.name}`, registryRef);
  const profileHeaders = ["id", "name", "address", "locality", "city", "state", "phone", "verified", "active", "zimmedarId", "updatedAt"];
  await writeTable(spreadsheetId, "Mosque Profile", profileHeaders, [profileHeaders.map((key) => cell(key === "id" ? mosqueId : mosque[key]))]);
  const schedules = (await db.collection("prayer_times").where("mosqueId", "==", mosqueId).orderBy("date", "desc").limit(400).get()).docs;
  await writeTable(spreadsheetId, "Daily Prayer Timings", ["date", "source", "timings", "updatedBy", "updatedAt"], rowsFrom(schedules, ["date", "source", "timings", "updatedBy", "updatedAt"]));
  await writeTable(spreadsheetId, "Jamaat Schedules", ["date", "fajr", "dhuhr", "asr", "maghrib", "isha"], schedules.map((doc) => {
    const t = doc.data().timings ?? {};
    return [cell(doc.data().date), cell(t.fajr?.jamaat), cell(t.dhuhr?.jamaat), cell(t.asr?.jamaat), cell(t.maghrib?.jamaat), cell(t.isha?.jamaat)];
  }));
  const logs = (await db.collection("prayer_update_logs").where("mosqueId", "==", mosqueId).orderBy("createdAt", "desc").limit(1000).get()).docs;
  await writeTable(spreadsheetId, "Timing Update History", ["id", "date", "oldValues", "newValues", "updatedBy", "createdAt"], rowsFrom(logs, ["id", "date", "oldValues", "newValues", "updatedBy", "createdAt"]));
  await writeTable(spreadsheetId, "Zimmedar Activity", ["actor", "action", "target", "timestamp"], logs.map((doc) => [cell(doc.data().updatedBy), "prayer_times.updated", mosqueId, cell(doc.data().createdAt)]));
  const events = (await db.collection("mosque_events").where("mosqueId", "==", mosqueId).limit(1000).get()).docs;
  await writeTable(spreadsheetId, "Mosque Events", ["id", "title", "description", "date", "startTime", "endTime", "venue", "status"], rowsFrom(events, ["id", "title", "description", "date", "startTime", "endTime", "venue", "status"]));
  const announcements = (await db.collection("announcements").where("mosqueId", "==", mosqueId).limit(1000).get()).docs;
  await writeTable(spreadsheetId, "Announcements", ["id", "title", "body", "priority", "status", "publishedAt"], rowsFrom(announcements, ["id", "title", "body", "priority", "status", "publishedAt"]));
  await ensureTab(spreadsheetId, "Monthly Reports", ["month", "prayerUpdates", "events", "announcements", "generatedAt"]);
  await registryRef.set({ mosqueId, spreadsheetId, lastSyncedAt: FieldValue.serverTimestamp(), status: "connected" }, { merge: true });
}

async function processQueue() {
  const queue = await db.collection("sheets_sync_queue").where("status", "in", ["pending", "retry"]).orderBy("createdAt").limit(15).get();
  for (const doc of queue.docs) {
    const data = doc.data();
    try {
      await doc.ref.set({ status: "running", attempts: FieldValue.increment(1), startedAt: FieldValue.serverTimestamp() }, { merge: true });
      if (data.type === "create_mosque_workbook" || data.type === "prayer_update") await ensureMosqueWorkbook(cleanString(data.mosqueId, "mosqueId", 3, 128));
      await doc.ref.set({ status: "completed", completedAt: FieldValue.serverTimestamp(), error: null }, { merge: true });
    } catch (error) {
      const attempts = (data.attempts ?? 0) + 1;
      await doc.ref.set({ status: attempts >= 4 ? "failed" : "retry", error: error instanceof Error ? error.message : "Sync failed", lastAttemptAt: FieldValue.serverTimestamp() }, { merge: true });
    }
  }
}

async function runSync(actorId: string) {
  const lockRef = db.collection("integration_settings").doc("sync_lock");
  await db.runTransaction(async (transaction) => {
    const lock = await transaction.get(lockRef);
    const started = lock.data()?.startedAt?.toDate?.()?.getTime?.() ?? 0;
    if (lock.data()?.status === "running" && Date.now() - started < 10 * 60 * 1000) throw new Error("A Google Sheets synchronization is already running.");
    transaction.set(lockRef, { status: "running", actorId, startedAt: FieldValue.serverTimestamp() });
  });
  const logRef = await db.collection("sheets_sync_logs").add({ actorId, status: "running", startedAt: FieldValue.serverTimestamp(), masters: {}, mosqueWorkbooks: 0 });
  try {
    const registryRef = db.collection("integration_settings").doc("google_sheets");
    const masterStatus: Record<string, string> = {};
    for (const name of MASTER_NAMES) {
      const spreadsheetId = await ensureSpreadsheet(`MCM_${name}`, registryRef, name);
      const data = await masterData(name);
      await writeTable(spreadsheetId, "Data", data.headers, data.rows);
      masterStatus[name] = spreadsheetId;
    }
    await processQueue();
    const approved = await db.collection("mosques").where("verified", "==", true).get();
    for (const mosque of approved.docs) await ensureMosqueWorkbook(mosque.id);
    await logRef.set({ status: "success", masters: masterStatus, mosqueWorkbooks: approved.size, completedAt: FieldValue.serverTimestamp() }, { merge: true });
    await audit(actorId, "google_sheets.sync_completed", "integration", "google-sheets", undefined, { masters: MASTER_NAMES.length, mosqueWorkbooks: approved.size });
    return { success: true, masters: masterStatus, mosqueWorkbooks: approved.size };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Google Sheets sync failed.";
    await logRef.set({ status: "error", error: message, completedAt: FieldValue.serverTimestamp() }, { merge: true });
    await audit(actorId, "google_sheets.sync_failed", "integration", "google-sheets", undefined, { error: message });
    throw error;
  } finally {
    await lockRef.set({ status: "idle", finishedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
}

export const syncGoogleSheets = onCall({ timeoutSeconds: 540, memory: "1GiB" }, async (request) => {
  const actor = requireSuperAdmin(request);
  return runSync(actor.uid);
});

export const scheduledGoogleSheetsSync = onSchedule({ schedule: "30 2 * * *", timeZone: "Asia/Kolkata", timeoutSeconds: 540, memory: "1GiB" }, async () => {
  await runSync("system");
});
