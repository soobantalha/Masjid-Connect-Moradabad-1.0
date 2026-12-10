import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { auth as googleAuthApi, sheets, type sheets_v4 } from "googleapis/build/src/apis/sheets";
import { getFirebaseAdminDb } from "@/lib/firebase-admin";
import { serializeRecord } from "@/lib/server-records";

export const MASTER_SHEETS = [
  "MASTER_MASJID",
  "ZIMMEDAR_USERS",
  "VISITORS",
  "PRAYER_LOGS",
  "VERIFICATION",
  "EVENTS",
  "NOTIFICATIONS",
  "AUDIT_LOGS",
  "MONTHLY_REPORTS",
  "MOSQUE_ANALYTICS",
  "AD_REVENUE_REPORTS",
] as const;

type MasterName = (typeof MASTER_SHEETS)[number];
type Db = FirebaseFirestore.Firestore;
type SheetsClient = sheets_v4.Sheets;

type Target =
  | { kind: "master-tab"; spreadsheetId: string; tab: string }
  | { kind: "workbook"; spreadsheetId: string };

export class SheetsSyncError extends Error {
  constructor(message: string, readonly status = 500) {
    super(message);
  }
}

interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  project_id?: string;
}

let cachedCredentials: ServiceAccountCredentials | null | undefined;
let cachedSheets: SheetsClient | null | undefined;

function serviceAccount(): ServiceAccountCredentials | null {
  if (cachedCredentials !== undefined) return cachedCredentials;
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!json) {
    cachedCredentials = null;
    return cachedCredentials;
  }
  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (typeof parsed.client_email !== "string" || typeof parsed.private_key !== "string") {
      throw new Error("Service-account JSON is missing client_email or private_key.");
    }
    cachedCredentials = {
      client_email: parsed.client_email,
      private_key: parsed.private_key.replace(/\\n/g, "\n"),
      project_id: typeof parsed.project_id === "string" ? parsed.project_id : undefined,
    };
  } catch {
    throw new SheetsSyncError(
      "The Google service-account JSON is invalid. Paste the complete JSON key into GOOGLE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_JSON in Vercel.",
      503,
    );
  }
  return cachedCredentials;
}

export function sheetsServiceAccountEmail() {
  try {
    return serviceAccount()?.client_email ?? null;
  } catch {
    return null;
  }
}

export function isSheetsCredentialConfigured() {
  return Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON ||
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    process.env.K_SERVICE,
  );
}

function sheetsCredentialError() {
  if (!isSheetsCredentialConfigured()) return null;
  try {
    serviceAccount();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "The Google service-account credential is invalid.";
  }
}

function sheetsClient(): SheetsClient {
  if (cachedSheets !== undefined) {
    if (!cachedSheets) throw new SheetsSyncError("Google Sheets credentials are not configured.", 503);
    return cachedSheets;
  }
  const scopes = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive.file",
  ];
  const credentials = serviceAccount();
  if (!credentials && !process.env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.K_SERVICE) {
    cachedSheets = null;
    throw new SheetsSyncError(
      "Google Sheets is not configured. Add GOOGLE_SERVICE_ACCOUNT_JSON (or the existing FIREBASE_SERVICE_ACCOUNT_JSON) to the Vercel server environment.",
      503,
    );
  }
  const auth = new googleAuthApi.GoogleAuth({
    ...(credentials ? { credentials } : {}),
    scopes,
  });
  cachedSheets = sheets({ version: "v4", auth });
  return cachedSheets;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(operation: () => Promise<T>, attempts = 4): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const status = Number(
        (error as { code?: number; response?: { status?: number } }).code ??
        (error as { response?: { status?: number } }).response?.status,
      );
      if (![429, 500, 502, 503, 504].includes(status) || attempt === attempts - 1) break;
      await sleep(2 ** attempt * 1000 + Math.floor(Math.random() * 350));
    }
  }
  throw lastError;
}

function cell(value: unknown): string | number | boolean {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }
  if (typeof value === "object") return JSON.stringify(serializeRecord(value));
  if (typeof value === "string") {
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
    return safe.slice(0, 45000);
  }
  return typeof value === "number" || typeof value === "boolean" ? value : String(value);
}

function rowsFrom(docs: FirebaseFirestore.QueryDocumentSnapshot[], columns: string[]) {
  return docs.map((doc) => columns.map((column) => cell(column === "id" ? doc.id : doc.data()[column])));
}

function quoteTab(title: string) {
  return `'${title.replace(/'/g, "''")}'`;
}

async function ensureTab(
  sheets: SheetsClient,
  spreadsheetId: string,
  title: string,
  headers: string[],
  rowCount: number,
) {
  const metadata = await withRetry(() => sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title,gridProperties)",
  }));
  const existing = metadata.data.sheets?.find((sheet) => sheet.properties?.title === title);
  const requiredRows = Math.max(1000, rowCount + 10);
  const requiredColumns = Math.max(10, headers.length + 2);
  if (!existing) {
    await withRetry(() => sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{
          addSheet: {
            properties: { title, gridProperties: { rowCount: requiredRows, columnCount: requiredColumns } },
          },
        }],
      },
    }));
  } else if (
    (existing.properties?.gridProperties?.rowCount ?? 0) < requiredRows ||
    (existing.properties?.gridProperties?.columnCount ?? 0) < requiredColumns
  ) {
    await withRetry(() => sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{
          updateSheetProperties: {
            properties: {
              sheetId: existing.properties?.sheetId,
              gridProperties: { rowCount: requiredRows, columnCount: requiredColumns },
            },
            fields: "gridProperties(rowCount,columnCount)",
          },
        }],
      },
    }));
  }
  if (headers.length) {
    await withRetry(() => sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${quoteTab(title)}!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [headers] },
    }));
  }
}

async function writeTable(
  sheets: SheetsClient,
  spreadsheetId: string,
  title: string,
  headers: string[],
  rows: (string | number | boolean)[][],
) {
  await ensureTab(sheets, spreadsheetId, title, headers, rows.length);
  await withRetry(() => sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${quoteTab(title)}!A2:ZZ`,
    requestBody: {},
  }));
  if (!rows.length) return;
  await withRetry(() => sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${quoteTab(title)}!A2`,
    valueInputOption: "RAW",
    requestBody: { values: rows },
  }));
}

async function masterData(db: Db, name: MasterName): Promise<{ headers: string[]; rows: (string | number | boolean)[][] }> {
  switch (name) {
    case "MASTER_MASJID": {
      const docs = (await db.collection("mosques").limit(5000).get()).docs
        .sort((a, b) => String(a.data().name ?? "").localeCompare(String(b.data().name ?? "")));
      const headers = ["id", "name", "address", "locality", "city", "state", "postalCode", "phone", "latitude", "longitude", "verified", "active", "zimmedarId", "updatedAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "ZIMMEDAR_USERS": {
      const docs = (await db.collection("users").limit(5000).get()).docs;
      const headers = ["id", "displayName", "email", "emailVerified", "authProvider", "mobilePrivate", "role", "status", "mosqueId", "approvedAt", "nextVerificationAt", "updatedAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "VISITORS": {
      const docs = (await db.collection("visitor_analytics").limit(500).get()).docs;
      const headers = ["date", "totalEvents", "uniqueInstallations", "events", "updatedAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "PRAYER_LOGS": {
      const docs = (await db.collection("prayer_update_logs").limit(5000).get()).docs;
      const headers = ["id", "mosqueId", "date", "oldValues", "newValues", "updatedBy", "actorType", "status", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "VERIFICATION": {
      const docs = (await db.collection("zimmedar_requests").limit(5000).get()).docs;
      const headers = ["id", "fullName", "email", "emailVerified", "authProvider", "mobilePrivate", "mosqueName", "mosqueAddress", "position", "status", "reviewedBy", "reviewedAt", "mosqueId", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "EVENTS": {
      const [mosque, global] = await Promise.all([
        db.collection("mosque_events").limit(5000).get(),
        db.collection("global_events").limit(5000).get(),
      ]);
      const headers = ["type", "id", "title", "description", "date", "startTime", "endTime", "venue", "mosqueId", "city", "status", "updatedAt"];
      return {
        headers,
        rows: [
          ...mosque.docs.map((doc) => headers.map((key) => cell(key === "type" ? "mosque" : key === "id" ? doc.id : doc.data()[key]))),
          ...global.docs.map((doc) => headers.map((key) => cell(key === "type" ? "global" : key === "id" ? doc.id : doc.data()[key]))),
        ],
      };
    }
    case "NOTIFICATIONS": {
      const docs = (await db.collection("notification_logs").limit(5000).get()).docs;
      const headers = ["id", "title", "body", "audience", "targetId", "topic", "priority", "status", "messageId", "error", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "AUDIT_LOGS": {
      const docs = (await db.collection("audit_logs").limit(5000).get()).docs;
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
      return {
        headers,
        rows: [[month, mosques.data().count, requests.data().count, logs.data().count, events.data().count, new Date().toISOString()]],
      };
    }
    case "AD_REVENUE_REPORTS": {
      const docs = (await db.collection("notification_logs").where("audience", "==", "advertising-report").limit(100).get()).docs;
      const headers = ["id", "status", "note", "createdAt"];
      return {
        headers,
        rows: docs.length
          ? rowsFrom(docs, headers)
          : [["not-connected", "No approved advertising account", "Revenue is populated only after real AdSense reporting is connected.", new Date().toISOString()]],
      };
    }
  }
}

async function writeMosqueData(
  db: Db,
  sheets: SheetsClient,
  mosqueId: string,
  target: Target,
) {
  const mosqueSnap = await db.collection("mosques").doc(mosqueId).get();
  if (!mosqueSnap.exists) throw new Error(`Mosque ${mosqueId} was not found.`);
  const mosque = mosqueSnap.data()!;
  const [scheduleSnap, logSnap, eventSnap, announcementSnap] = await Promise.all([
    db.collection("prayer_times").where("mosqueId", "==", mosqueId).limit(400).get(),
    db.collection("prayer_update_logs").where("mosqueId", "==", mosqueId).limit(1000).get(),
    db.collection("mosque_events").where("mosqueId", "==", mosqueId).limit(1000).get(),
    db.collection("announcements").where("mosqueId", "==", mosqueId).limit(1000).get(),
  ]);

  const profileHeaders = ["id", "name", "address", "locality", "city", "state", "phone", "verified", "active", "zimmedarId", "updatedAt"];
  const profileRows = [profileHeaders.map((key) => cell(key === "id" ? mosqueId : mosque[key]))];
  const scheduleRows = rowsFrom(scheduleSnap.docs, ["date", "source", "timings", "updatedBy", "updatedAt"]);
  const jamaatRows = scheduleSnap.docs.map((doc) => {
    const timings = doc.data().timings ?? {};
    return [
      cell(doc.data().date),
      cell(timings.fajr?.jamaat),
      cell(timings.dhuhr?.jamaat),
      cell(timings.asr?.jamaat),
      cell(timings.maghrib?.jamaat),
      cell(timings.isha?.jamaat),
    ];
  });
  const logRows = rowsFrom(logSnap.docs, ["id", "date", "oldValues", "newValues", "updatedBy", "createdAt"]);
  const eventRows = rowsFrom(eventSnap.docs, ["id", "title", "description", "date", "startTime", "endTime", "venue", "status"]);
  const announcementRows = rowsFrom(announcementSnap.docs, ["id", "title", "body", "priority", "status", "publishedAt"]);

  if (target.kind === "workbook") {
    await writeTable(sheets, target.spreadsheetId, "Mosque Profile", profileHeaders, profileRows);
    await writeTable(sheets, target.spreadsheetId, "Daily Prayer Timings", ["date", "source", "timings", "updatedBy", "updatedAt"], scheduleRows);
    await writeTable(sheets, target.spreadsheetId, "Jamaat Schedules", ["date", "fajr", "dhuhr", "asr", "maghrib", "isha"], jamaatRows);
    await writeTable(sheets, target.spreadsheetId, "Timing Update History", ["id", "date", "oldValues", "newValues", "updatedBy", "createdAt"], logRows);
    await writeTable(sheets, target.spreadsheetId, "Zimmedar Activity", ["actor", "action", "target", "timestamp"], logSnap.docs.map((doc) => [cell(doc.data().updatedBy), "prayer_times.updated", mosqueId, cell(doc.data().createdAt)]));
    await writeTable(sheets, target.spreadsheetId, "Mosque Events", ["id", "title", "description", "date", "startTime", "endTime", "venue", "status"], eventRows);
    await writeTable(sheets, target.spreadsheetId, "Announcements", ["id", "title", "body", "priority", "status", "publishedAt"], announcementRows);
    await ensureTab(sheets, target.spreadsheetId, "Monthly Reports", ["month", "prayerUpdates", "events", "announcements", "generatedAt"], 1);
  } else {
    const prefix = `M_${mosqueId}`;
    await writeTable(sheets, target.spreadsheetId, `${prefix}_PROFILE`, profileHeaders, profileRows);
    await writeTable(sheets, target.spreadsheetId, `${prefix}_TIMINGS`, ["date", "source", "timings", "updatedBy", "updatedAt"], scheduleRows);
    await writeTable(sheets, target.spreadsheetId, `${prefix}_JAMAAT`, ["date", "fajr", "dhuhr", "asr", "maghrib", "isha"], jamaatRows);
    await writeTable(sheets, target.spreadsheetId, `${prefix}_EVENTS`, ["id", "title", "description", "date", "startTime", "endTime", "venue", "status"], eventRows);
    await writeTable(sheets, target.spreadsheetId, `${prefix}_ANNOUNCEMENTS`, ["id", "title", "body", "priority", "status", "publishedAt"], announcementRows);
  }
}

function readableGoogleError(error: unknown, spreadsheetId: string) {
  const status = Number(
    (error as { code?: number; response?: { status?: number } }).code ??
    (error as { response?: { status?: number } }).response?.status,
  );
  const email = sheetsServiceAccountEmail();
  const message = error instanceof Error ? error.message : "Google Sheets request failed.";
  if (/has not been used|it is disabled|accessNotConfigured|SERVICE_DISABLED/i.test(message)) {
    let projectId: string | undefined;
    try {
      projectId = serviceAccount()?.project_id;
    } catch {
      projectId = undefined;
    }
    const consoleUrl = `https://console.cloud.google.com/apis/library/sheets.googleapis.com${projectId ? `?project=${encodeURIComponent(projectId)}` : ""}`;
    return `The Google Sheets API is disabled${projectId ? ` for Google Cloud project ${projectId}` : " for the service account's Google Cloud project"}. Enable it at ${consoleUrl}, wait a few minutes, then retry. Workbook: ${spreadsheetId}.`;
  }
  if (status === 404) {
    return `Spreadsheet ${spreadsheetId} was not found or is not visible to the service account. Confirm the workbook ID and share it with ${email ?? "the service-account email"} as Editor.`;
  }
  if (status === 403) {
    return `Google Sheets denied access to spreadsheet ${spreadsheetId}. Share that workbook with ${email ?? "the service-account email"} as Editor and confirm the service account has permission to edit it.`;
  }
  if (status === 429) return "Google Sheets rate-limited the synchronization. Wait a minute and retry.";
  return message;
}

export function configuredMasterSpreadsheetId() {
  const raw = process.env.GOOGLE_SHEETS_MASTER_SPREADSHEET_ID?.trim();
  if (!raw) return null;
  const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  if (/^https?:\/\//i.test(raw)) {
    if (/script\.google\.com\/macros\//i.test(raw)) {
      throw new SheetsSyncError(
        "GOOGLE_SHEETS_MASTER_SPREADSHEET_ID is set to a Google Apps Script web-app URL, not a spreadsheet. Open the actual Google Sheet and copy its docs.google.com/spreadsheets/d/... URL or workbook ID into this variable, then redeploy.",
        400,
      );
    }
    throw new SheetsSyncError(
      "GOOGLE_SHEETS_MASTER_SPREADSHEET_ID must be a Google Sheets workbook ID or a https://docs.google.com/spreadsheets/d/... URL. Replace the configured web address and redeploy.",
      400,
    );
  }
  if (!/^[a-zA-Z0-9-_]{20,200}$/.test(raw)) {
    throw new SheetsSyncError(
      "GOOGLE_SHEETS_MASTER_SPREADSHEET_ID is not a valid Google Sheets workbook ID. Copy the ID from the actual spreadsheet URL and redeploy.",
      400,
    );
  }
  return raw;
}

export async function getSheetsStatus() {
  const db = getFirebaseAdminDb();
  const credentialError = sheetsCredentialError();
  let registry: Record<string, unknown> = {};
  let lastSync: FirebaseFirestore.DocumentData | null = null;
  const statusErrors: string[] = [];

  if (db) {
    try {
      registry = (await db.collection("integration_settings").doc("google_sheets").get()).data() ?? {};
    } catch (error) {
      statusErrors.push(error instanceof Error ? error.message : "The Sheets registry could not be read.");
    }
    try {
      const latest = await db.collection("sheets_sync_logs").orderBy("startedAt", "desc").limit(1).get();
      lastSync = latest.docs[0]?.data() ?? null;
    } catch (error) {
      statusErrors.push(error instanceof Error ? error.message : "The latest Sheets sync log could not be read.");
    }
  } else {
    statusErrors.push("Firebase Admin is not configured on the server.");
  }

  let masterSpreadsheetId: string | null = null;
  let destinationError: string | null = null;
  try {
    masterSpreadsheetId = configuredMasterSpreadsheetId();
  } catch (error) {
    destinationError = error instanceof Error ? error.message : "The destination workbook configuration is invalid.";
    statusErrors.push(destinationError);
  }
  const registryEntries = MASTER_SHEETS.filter((name) => typeof registry[name] === "string");
  return {
    credentialsConfigured: isSheetsCredentialConfigured() && !credentialError,
    credentialError,
    serviceAccountEmail: sheetsServiceAccountEmail(),
    masterSpreadsheetId,
    destinationError,
    registryEntries,
    destinationConfigured: Boolean(masterSpreadsheetId) || registryEntries.length > 0,
    statusErrors,
    lastSync: lastSync ? serializeRecord(lastSync) : null,
  };
}

export async function syncGoogleSheets(actorId: string) {
  const db = getFirebaseAdminDb();
  if (!db) throw new SheetsSyncError("Firebase Admin is not configured on the server.", 503);
  if (!isSheetsCredentialConfigured()) {
    throw new SheetsSyncError(
      "Google Sheets credentials are not configured. Add GOOGLE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_JSON in Vercel, enable the Google Sheets API, then redeploy.",
      503,
    );
  }
  const credentialError = sheetsCredentialError();
  if (credentialError) throw new SheetsSyncError(credentialError, 503);

  const masterSpreadsheetId = configuredMasterSpreadsheetId();
  const registrySnap = await db.collection("integration_settings").doc("google_sheets").get();
  const registry = registrySnap.data() ?? {};
  const hasRegistryTarget = MASTER_SHEETS.some((name) => typeof registry[name] === "string");
  if (!masterSpreadsheetId && !hasRegistryTarget) {
    const email = sheetsServiceAccountEmail();
    throw new SheetsSyncError(
      `No destination workbook is configured. Create a Google Sheet, share it with ${email ?? "the service-account email"} as Editor, and set GOOGLE_SHEETS_MASTER_SPREADSHEET_ID to its ID or full URL in Vercel. Alternatively, bootstrap per-master IDs in integration_settings/google_sheets.`,
      400,
    );
  }

  const lockRef = db.collection("integration_settings").doc("sync_lock");
  await db.runTransaction(async (transaction) => {
    const lock = await transaction.get(lockRef);
    const data = lock.data();
    const started = data?.heartbeatAt?.toDate?.()?.getTime?.()
      ?? data?.startedAt?.toDate?.()?.getTime?.()
      ?? 0;
    // A serverless invocation can be terminated without running finally. A
    // short heartbeat lease makes the next retry safe instead of leaving a
    // permanent "already running" lock behind.
    if (data?.status === "running" && Date.now() - started < 2 * 60 * 1000) {
      throw new SheetsSyncError("A Google Sheets synchronization is already running. Try again shortly.", 409);
    }
    transaction.set(lockRef, {
      status: "running",
      actorId,
      startedAt: FieldValue.serverTimestamp(),
      heartbeatAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
  const heartbeat = () => lockRef.set({ heartbeatAt: FieldValue.serverTimestamp() }, { merge: true });

  const logRef = db.collection("sheets_sync_logs").doc();
  await logRef.set({
    actorId,
    status: "running",
    startedAt: FieldValue.serverTimestamp(),
    masters: {},
    mosqueWorkbooks: 0,
  });

  const masterResults: { name: string; status: string; spreadsheetId?: string; tab?: string; rows?: number; error?: string }[] = [];
  let mosqueWorkbooks = 0;
  const errors: string[] = [];

  try {
    const sheets = sheetsClient();
    for (const name of MASTER_SHEETS) {
      const registryId = typeof registry[name] === "string" ? registry[name] as string : null;
      const target: Target | null = registryId
        ? { kind: "workbook", spreadsheetId: registryId }
        : masterSpreadsheetId
          ? { kind: "master-tab", spreadsheetId: masterSpreadsheetId, tab: name }
          : null;
      if (!target) {
        const message = "No destination workbook is configured for this dataset.";
        masterResults.push({ name, status: "not-configured", error: message });
        errors.push(`${name}: ${message}`);
        continue;
      }
      try {
        const data = await masterData(db, name);
        const tab = target.kind === "workbook" ? "Data" : target.tab;
        await writeTable(sheets, target.spreadsheetId, tab, data.headers, data.rows);
        masterResults.push({
          name,
          status: "synced",
          spreadsheetId: target.spreadsheetId,
          tab,
          rows: data.rows.length,
        });
      } catch (error) {
        const message = readableGoogleError(error, target.spreadsheetId);
        masterResults.push({ name, status: "error", spreadsheetId: target.spreadsheetId, error: message });
        errors.push(`${name}: ${message}`);
      }
      await heartbeat();
    }

    const mosques = await db.collection("mosques").where("verified", "==", true).limit(1000).get();
    let skippedMosqueWorkbooks = 0;
    for (const mosque of mosques.docs) {
      const mapping = (await db.collection("mosque_sheets").doc(mosque.id).get()).data();
      const target: Target | null = typeof mapping?.spreadsheetId === "string"
        ? { kind: "workbook", spreadsheetId: mapping.spreadsheetId }
        : masterSpreadsheetId
          ? { kind: "master-tab", spreadsheetId: masterSpreadsheetId, tab: `M_${mosque.id}` }
          : null;
      if (!target) {
        skippedMosqueWorkbooks += 1;
        continue;
      }
      try {
        await writeMosqueData(db, sheets, mosque.id, target);
        mosqueWorkbooks += 1;
        if (target.kind === "workbook") {
          await db.collection("mosque_sheets").doc(mosque.id).set({
            mosqueId: mosque.id,
            spreadsheetId: target.spreadsheetId,
            lastSyncedAt: FieldValue.serverTimestamp(),
            status: "connected",
          }, { merge: true });
        }
      } catch (error) {
        const message = readableGoogleError(error, target.spreadsheetId);
        errors.push(`Mosque ${mosque.id}: ${message}`);
      }
      await heartbeat();
    }

    if (skippedMosqueWorkbooks > 0) {
      errors.push(`${skippedMosqueWorkbooks} verified mosque(s) have no per-mosque workbook mapping or master workbook destination.`);
    }
    const syncedMasters = masterResults.filter((result) => result.status === "synced").length;
    const status = errors.length ? (syncedMasters || mosqueWorkbooks ? "partial" : "error") : "success";
    await logRef.set({
      status,
      masters: Object.fromEntries(masterResults.map((result) => [result.name, result.status === "synced" ? result.spreadsheetId : result.status])),
      masterResults,
      mosqueWorkbooks,
      errors,
      completedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await db.collection("audit_logs").add({
      actorId,
      action: `google_sheets.sync_${status}`,
      targetType: "integration",
      targetId: "google-sheets",
      newValues: { syncedMasters, mosqueWorkbooks, errors: errors.slice(0, 5) },
      createdAt: FieldValue.serverTimestamp(),
    });

    return {
      success: status !== "error",
      status,
      syncedMasters,
      totalMasters: MASTER_SHEETS.length,
      mosqueWorkbooks,
      results: masterResults,
      errors,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Google Sheets synchronization failed.";
    await logRef.set({
      status: "error",
      error: message,
      masterResults,
      mosqueWorkbooks,
      errors: [...errors, message],
      completedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await db.collection("audit_logs").add({
      actorId,
      action: "google_sheets.sync_failed",
      targetType: "integration",
      targetId: "google-sheets",
      newValues: { error: message },
      createdAt: FieldValue.serverTimestamp(),
    });
    if (error instanceof SheetsSyncError) throw error;
    throw new SheetsSyncError(message, 502);
  } finally {
    await lockRef.set({ status: "idle", finishedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
}
