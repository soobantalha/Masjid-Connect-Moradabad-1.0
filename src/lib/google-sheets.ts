import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { auth as googleAuthApi, sheets, type sheets_v4 } from "googleapis/build/src/apis/sheets";
import { getFirebaseAdminDb } from "@/lib/firebase-admin";
import { serializeRecord } from "@/lib/server-records";
import { siteUrl } from "@/lib/env";
import type { VisitorProfile } from "@/lib/types";

export const MASTER_SHEETS = [
  "MASTER_MASJID",
  "ZIMMEDAR_USERS",
  "VISITORS",
  "VISITOR_PROFILES",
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
type SheetValue = string | number | boolean | { formula: string };

function formulaCell(formula: string): { formula: string } {
  return { formula };
}

function hyperlinkCell(url: string, label: string) {
  const safeUrl = url.replace(/"/g, "%22");
  const safeLabel = label.replace(/"/g, "'");
  return formulaCell(`=HYPERLINK("${safeUrl}","${safeLabel}")`);
}

function publicMosqueUrl(id: string) {
  return new URL(`/mosques/${encodeURIComponent(id)}`, siteUrl).toString();
}

function spreadsheetCell(value: SheetValue) {
  if (typeof value === "object" && value !== null && "formula" in value) return value.formula;
  return cell(value);
}

function humanizeHeader(header: string) {
  const labels: Record<string, string> = {
    id: "ID",
    ids: "IDs",
    url: "URL",
    email: "Email",
    phone: "Phone",
    postalCode: "Postal Code",
    zimmedarId: "Manager User ID",
    preferredMosqueId: "Preferred Mosque ID",
    preferredMosqueName: "Preferred Mosque",
    mosqueId: "Mosque ID",
    actorId: "Actor ID",
    targetId: "Target ID",
    authProvider: "Sign-in Provider",
    mobilePrivate: "Private Mobile",
    emailVerified: "Email Verified",
    fullName: "Full Name",
    applicantRole: "Submitter Role",
    imamName: "Imam Name",
    mutawalliName: "Mutawalli Name",
    mosqueName: "Mosque Name",
    mosqueAddress: "Mosque Address",
    officialPhone: "Official Phone",
    createdAt: "Created At",
    updatedAt: "Last Updated",
    lastMessageAt: "Last Message At",
    jamaat: "Jamaat",
    azaan: "Azaan",
  };
  if (labels[header]) return labels[header];
  const spaced = header.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : header;
}

/**
 * Public worksheet titles use professional English. Internal registry keys and
 * role/claim IDs remain unchanged for backwards compatibility with existing
 * integrations and Firestore records.
 */
const MASTER_TAB_TITLES: Partial<Record<MasterName, string>> = {
  ZIMMEDAR_USERS: "MANAGER_USERS",
};

function masterTabTitle(name: MasterName) {
  return MASTER_TAB_TITLES[name] ?? name;
}

function sheetDisplayName(title: string) {
  const names: Record<string, string> = {
    MASTER_MASJID: "Master Mosque Directory",
    MANAGER_USERS: "Mosque Manager Accounts",
    ZIMMEDAR_USERS: "Mosque Manager Accounts",
    VISITORS: "Visitor Analytics",
    VISITOR_PROFILES: "Private Visitor Profiles",
    PRAYER_LOGS: "Prayer Update History",
    VERIFICATION: "Manager Verification",
    EVENTS: "Community Events",
    NOTIFICATIONS: "Notifications",
    AUDIT_LOGS: "Security Audit Log",
    MONTHLY_REPORTS: "Monthly Reports",
    MOSQUE_ANALYTICS: "Mosque Analytics",
    AD_REVENUE_REPORTS: "Advertising Reports",
  };
  if (names[title]) return names[title];
  if (title.startsWith("M_")) {
    const suffix = title.split("_").pop();
    const mosqueId = title.slice(2, title.length - (suffix?.length ?? 0) - 1);
    const friendly = suffix === "PROFILE" ? "Mosque Profile"
      : suffix === "TIMINGS" ? "Daily Prayer Timings"
      : suffix === "JAMAAT" ? "Jamaat Schedules"
      : suffix === "EVENTS" ? "Mosque Events"
      : suffix === "ANNOUNCEMENTS" ? "Announcements"
      : "Mosque Records";
    return `${friendly} · ${mosqueId}`;
  }
  return title;
}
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

const SHEET_COLORS = {
  emerald: { red: 0.047, green: 0.173, blue: 0.137 },
  champagne: { red: 0.843, green: 0.733, blue: 0.478 },
  ivory: { red: 0.969, green: 0.961, blue: 0.937 },
  white: { red: 1, green: 1, blue: 1 },
  slate: { red: 0.36, green: 0.42, blue: 0.39 },
};

async function ensureTab(
  sheets: SheetsClient,
  spreadsheetId: string,
  title: string,
  headers: string[],
  rowCount: number,
): Promise<number | undefined> {
  const metadata = await withRetry(() => sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title,gridProperties)",
  }));
  const existing = metadata.data.sheets?.find((sheet) => sheet.properties?.title === title);
  const requiredRows = Math.max(1000, rowCount + 10);
  const requiredColumns = Math.max(10, headers.length + 2);
  let sheetId = existing?.properties?.sheetId ?? undefined;
  if (!existing) {
    const response = await withRetry(() => sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{
          addSheet: {
            properties: { title, gridProperties: { rowCount: requiredRows, columnCount: requiredColumns } },
          },
        }],
      },
    }));
    sheetId = response.data.replies?.[0]?.addSheet?.properties?.sheetId ?? undefined;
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
  return sheetId;
}

async function formatTable(
  sheets: SheetsClient,
  spreadsheetId: string,
  sheetId: number | undefined,
  headers: string[],
  rowCount: number,
) {
  const columnCount = headers.length;
  if (sheetId == null || columnCount < 1) return;
  const bodyEnd = Math.max(2, Math.min(rowCount + 1, 1001));
  const columnWidths = headers.map((header) => Math.max(112, Math.min(280, 96 + header.length * 6)));
  await withRetry(() => sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          updateSheetProperties: {
            properties: {
              sheetId,
              gridProperties: { frozenRowCount: 1 },
              tabColor: SHEET_COLORS.emerald,
            },
            fields: "gridProperties.frozenRowCount,tabColor",
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: columnCount },
            cell: {
              userEnteredFormat: {
                backgroundColor: SHEET_COLORS.emerald,
                horizontalAlignment: "CENTER",
                verticalAlignment: "MIDDLE",
                wrapStrategy: "WRAP",
                textFormat: { foregroundColor: SHEET_COLORS.white, bold: true, fontSize: 10 },
              },
            },
            fields: "userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,wrapStrategy,textFormat)",
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 1, endRowIndex: bodyEnd, startColumnIndex: 0, endColumnIndex: columnCount },
            cell: {
              userEnteredFormat: {
                verticalAlignment: "TOP",
                wrapStrategy: "WRAP",
                textFormat: { foregroundColor: SHEET_COLORS.slate, fontSize: 9 },
              },
            },
            fields: "userEnteredFormat(verticalAlignment,wrapStrategy,textFormat)",
          },
        },
        {
          updateDimensionProperties: {
            range: { sheetId, dimension: "ROWS", startIndex: 0, endIndex: 1 },
            properties: { pixelSize: 38 },
            fields: "pixelSize",
          },
        },
        ...columnWidths.map((pixelSize, index) => ({
          updateDimensionProperties: {
            range: { sheetId, dimension: "COLUMNS", startIndex: index, endIndex: index + 1 },
            properties: { pixelSize },
            fields: "pixelSize",
          },
        })),
        {
          updateBorders: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: columnCount },
            bottom: { style: "SOLID_MEDIUM", color: SHEET_COLORS.champagne },
          },
        },
        {
          setBasicFilter: {
            filter: {
              range: { sheetId, startRowIndex: 0, endRowIndex: bodyEnd, startColumnIndex: 0, endColumnIndex: columnCount },
            },
          },
        },
      ],
    },
  }));
}

async function writeTable(
  sheets: SheetsClient,
  spreadsheetId: string,
  title: string,
  headers: string[],
  rows: SheetValue[][],
) {
  const displayHeaders = headers.map(humanizeHeader);
  const sheetId = await ensureTab(sheets, spreadsheetId, title, displayHeaders, rows.length);
  await withRetry(() => sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${quoteTab(title)}!A2:ZZ`,
    requestBody: {},
  }));
  if (rows.length) {
    await withRetry(() => sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${quoteTab(title)}!A2`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: rows.map((row) => row.map(spreadsheetCell)) },
    }));
  }
  await formatTable(sheets, spreadsheetId, sheetId, displayHeaders, rows.length);
}

async function masterData(db: Db, name: MasterName): Promise<{ headers: string[]; rows: SheetValue[][] }> {
  switch (name) {
    case "MASTER_MASJID": {
      const docs = (await db.collection("mosques").limit(5000).get()).docs
        .sort((a, b) => String(a.data().name ?? "").localeCompare(String(b.data().name ?? "")));
      const headers = ["id", "name", "address", "locality", "city", "state", "postalCode", "phone", "latitude", "longitude", "verified", "active", "zimmedarId", "updatedAt", "publicPage", "mapLink"];
      const rows = docs.map((doc) => {
        const data = doc.data();
        const lat = typeof data.latitude === "number" ? data.latitude : null;
        const lng = typeof data.longitude === "number" ? data.longitude : null;
        return headers.map((key) => {
          if (key === "id") return doc.id;
          if (key === "publicPage") return hyperlinkCell(publicMosqueUrl(doc.id), "Open mosque page");
          if (key === "mapLink") return lat != null && lng != null
            ? hyperlinkCell(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`, "Open map")
            : "Not recorded";
          return cell(data[key]);
        });
      });
      return { headers, rows };
    }
    case "ZIMMEDAR_USERS": {
      const docs = (await db.collection("users").limit(5000).get()).docs;
      const headers = ["id", "displayName", "email", "emailVerified", "authProvider", "mobilePrivate", "role", "status", "mosqueId", "approvedAt", "nextVerificationAt", "updatedAt", "emailLink"];
      const rows = docs.map((doc) => {
        const data = doc.data();
        const email = typeof data.email === "string" ? data.email : "";
        return headers.map((key) => {
          if (key === "id") return doc.id;
          if (key === "emailLink") return email
            ? hyperlinkCell(`mailto:${encodeURIComponent(email)}`, "Email manager")
            : "Not recorded";
          return cell(data[key]);
        });
      });
      return { headers, rows };
    }
    case "VISITORS": {
      const docs = (await db.collection("visitor_analytics").limit(500).get()).docs;
      const headers = ["date", "totalEvents", "uniqueInstallations", "events", "updatedAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "VISITOR_PROFILES": {
      const docs = (await db.collection("visitor_profiles").limit(5000).get()).docs
        .sort((a, b) => String(b.data().createdAt?.toDate?.()?.toISOString?.() ?? b.data().createdAt ?? "")
          .localeCompare(String(a.data().createdAt?.toDate?.()?.toISOString?.() ?? a.data().createdAt ?? "")));
      const headers = ["id", "name", "preferredMosqueId", "preferredMosqueName", "locale", "consentToSheets", "source", "createdAt", "updatedAt", "preferredMosqueLink"];
      const rows = docs.map((doc) => {
        const data = doc.data();
        const mosqueId = typeof data.preferredMosqueId === "string" ? data.preferredMosqueId : "";
        return headers.map((key) => {
          if (key === "id") return doc.id;
          if (key === "preferredMosqueLink") return mosqueId
            ? hyperlinkCell(publicMosqueUrl(mosqueId), "Open preferred mosque")
            : "No preference";
          return cell(data[key]);
        });
      });
      return { headers, rows };
    }
    case "PRAYER_LOGS": {
      const docs = (await db.collection("prayer_update_logs").limit(5000).get()).docs;
      const headers = ["id", "mosqueId", "date", "oldValues", "newValues", "updatedBy", "actorType", "status", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "VERIFICATION": {
      const docs = (await db.collection("zimmedar_requests").limit(5000).get()).docs;
      const headers = ["id", "fullName", "email", "emailVerified", "authProvider", "mobilePrivate", "mosqueName", "mosqueAddress", "applicantRole", "position", "imamName", "mutawalliName", "status", "reviewedBy", "reviewedAt", "mosqueId", "createdAt", "submitterEmailLink"];
      const rows = docs.map((doc) => {
        const data = doc.data();
        const email = typeof data.email === "string" ? data.email : "";
        return headers.map((key) => {
          if (key === "id") return doc.id;
          if (key === "submitterEmailLink") return email
            ? hyperlinkCell(`mailto:${encodeURIComponent(email)}`, "Email submitter")
            : "Not recorded";
          return cell(data[key]);
        });
      });
      return { headers, rows };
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
      const headers = ["id", "name", "verified", "active", "reliabilityStatus", "daysSincePrayerUpdate", "lastPrayerUpdateAt", "zimmedarId", "publicPage"];
      const rows = docs.map((doc) => {
        const data = doc.data();
        return headers.map((key) => {
          if (key === "id") return doc.id;
          if (key === "publicPage") return hyperlinkCell(publicMosqueUrl(doc.id), "Open mosque page");
          return cell(data[key]);
        });
      });
      return { headers, rows };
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

  const profileHeaders = ["id", "name", "address", "locality", "city", "state", "phone", "verified", "active", "zimmedarId", "updatedAt", "publicPage", "mapLink"];
  const lat = typeof mosque.latitude === "number" ? mosque.latitude : null;
  const lng = typeof mosque.longitude === "number" ? mosque.longitude : null;
  const profileRows = [profileHeaders.map((key) => {
    if (key === "id") return mosqueId;
    if (key === "publicPage") return hyperlinkCell(publicMosqueUrl(mosqueId), "Open mosque page");
    if (key === "mapLink") return lat != null && lng != null
      ? hyperlinkCell(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`, "Open map")
      : "Not recorded";
    return cell(mosque[key]);
  })];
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
    await writeTable(sheets, target.spreadsheetId, "Manager Activity", ["actor", "action", "target", "timestamp"], logSnap.docs.map((doc) => [cell(doc.data().updatedBy), "prayer_times.updated", mosqueId, cell(doc.data().createdAt)]));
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

interface DashboardLink {
  title: string;
  displayTitle?: string;
  sheetId: number;
  description: string;
  /** Optional external workbook URL. Internal worksheet links use sheetId. */
  href?: string;
}

async function writeWorkbookDashboard(
  sheets: SheetsClient,
  spreadsheetId: string,
  heading: string,
  subheading: string,
  links: DashboardLink[],
  metrics: { label: string; value: string | number }[],
) {
  const dashboardTitle = "DASHBOARD";
  const dashboardId = await ensureTab(sheets, spreadsheetId, dashboardTitle, [], Math.max(links.length + metrics.length + 12, 40));
  const values: (string | number)[][] = [
    [heading],
    [subheading],
    [],
    ["QUICK NAVIGATION"],
    ...links.map((link) => [
      link.href
        ? `=HYPERLINK("${link.href.replace(/"/g, "%22")}","Open ${(link.displayTitle ?? link.title).replace(/"/g, "'")}")`
        : `=HYPERLINK("#gid=${link.sheetId}","Open ${(link.displayTitle ?? link.title).replace(/"/g, "'")}")`,
      link.description,
    ]),
    [],
    ["NETWORK SNAPSHOT"],
    ...metrics.map((metric) => [metric.label, metric.value]),
    [],
    ["Generated from live Firestore records. Use the links above to open each worksheet."],
  ];
  await withRetry(() => sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${quoteTab(dashboardTitle)}!A:H`,
    requestBody: {},
  }));
  await withRetry(() => sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${quoteTab(dashboardTitle)}!A1`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values },
  }));
  if (dashboardId == null) return;
  await withRetry(() => sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          updateSheetProperties: {
            properties: { sheetId: dashboardId, index: 0, gridProperties: { frozenRowCount: 2 }, tabColor: SHEET_COLORS.champagne },
            fields: "index,gridProperties.frozenRowCount,tabColor",
          },
        },
        {
          repeatCell: {
            range: { sheetId: dashboardId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 8 },
            cell: { userEnteredFormat: { backgroundColor: SHEET_COLORS.emerald, verticalAlignment: "MIDDLE", textFormat: { foregroundColor: SHEET_COLORS.champagne, bold: true, fontSize: 18 } } },
            fields: "userEnteredFormat(backgroundColor,verticalAlignment,textFormat)",
          },
        },
        {
          repeatCell: {
            range: { sheetId: dashboardId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 8 },
            cell: { userEnteredFormat: { backgroundColor: SHEET_COLORS.ivory, verticalAlignment: "MIDDLE", wrapStrategy: "WRAP", textFormat: { foregroundColor: SHEET_COLORS.slate, fontSize: 10 } } },
            fields: "userEnteredFormat(backgroundColor,verticalAlignment,wrapStrategy,textFormat)",
          },
        },
        {
          repeatCell: {
            range: { sheetId: dashboardId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 8 },
            cell: { userEnteredFormat: { backgroundColor: SHEET_COLORS.champagne, textFormat: { foregroundColor: SHEET_COLORS.emerald, bold: true, fontSize: 10 } } },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        },
        {
          updateDimensionProperties: {
            range: { sheetId: dashboardId, dimension: "ROWS", startIndex: 0, endIndex: 1 },
            properties: { pixelSize: 56 },
            fields: "pixelSize",
          },
        },
        {
          updateDimensionProperties: {
            range: { sheetId: dashboardId, dimension: "COLUMNS", startIndex: 0, endIndex: 1 },
            properties: { pixelSize: 360 },
            fields: "pixelSize",
          },
        },
        {
          updateDimensionProperties: {
            range: { sheetId: dashboardId, dimension: "COLUMNS", startIndex: 1, endIndex: 2 },
            properties: { pixelSize: 520 },
            fields: "pixelSize",
          },
        },
        {
          repeatCell: {
            range: { sheetId: dashboardId, startRowIndex: 4, endRowIndex: 4 + links.length, startColumnIndex: 0, endColumnIndex: 1 },
            cell: { userEnteredFormat: { backgroundColor: SHEET_COLORS.white, textFormat: { foregroundColor: { red: 0.06, green: 0.35, blue: 0.65 }, underline: true, bold: true, fontSize: 10 } } },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        },
        {
          repeatCell: {
            range: { sheetId: dashboardId, startRowIndex: 4, endRowIndex: 4 + links.length, startColumnIndex: 1, endColumnIndex: 2 },
            cell: { userEnteredFormat: { backgroundColor: SHEET_COLORS.white, verticalAlignment: "MIDDLE", wrapStrategy: "WRAP", textFormat: { foregroundColor: SHEET_COLORS.slate, fontSize: 10 } } },
            fields: "userEnteredFormat(backgroundColor,verticalAlignment,wrapStrategy,textFormat)",
          },
        },
        {
          repeatCell: {
            range: { sheetId: dashboardId, startRowIndex: 5 + links.length, endRowIndex: 6 + links.length, startColumnIndex: 0, endColumnIndex: 8 },
            cell: { userEnteredFormat: { backgroundColor: SHEET_COLORS.champagne, textFormat: { foregroundColor: SHEET_COLORS.emerald, bold: true, fontSize: 10 } } },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        },
        {
          repeatCell: {
            range: { sheetId: dashboardId, startRowIndex: 6 + links.length, endRowIndex: 6 + links.length + metrics.length, startColumnIndex: 0, endColumnIndex: 1 },
            cell: { userEnteredFormat: { backgroundColor: SHEET_COLORS.ivory, textFormat: { foregroundColor: SHEET_COLORS.emerald, bold: true, fontSize: 10 } } },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        },
        {
          repeatCell: {
            range: { sheetId: dashboardId, startRowIndex: 6 + links.length, endRowIndex: 6 + links.length + metrics.length, startColumnIndex: 1, endColumnIndex: 2 },
            cell: { userEnteredFormat: { backgroundColor: SHEET_COLORS.ivory, textFormat: { foregroundColor: SHEET_COLORS.slate, fontSize: 11 } } },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        },
      ],
    },
  }));
}

async function workbookLinks(sheets: SheetsClient, spreadsheetId: string, titles?: string[]) {
  const metadata = await withRetry(() => sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title)",
  }));
  const sheetsById = new Map<string, number>();
  for (const sheet of metadata.data.sheets ?? []) {
    const title = sheet.properties?.title;
    const sheetId = sheet.properties?.sheetId;
    if (title && sheetId != null) sheetsById.set(title, sheetId);
  }
  const hasCanonicalManagers = sheetsById.has("MANAGER_USERS");
  const selected = (titles ?? [...sheetsById.keys()].filter((title) => title !== "DASHBOARD"))
    .filter((title) => !(hasCanonicalManagers && title === "ZIMMEDAR_USERS"))
    .sort((a, b) => sheetDisplayName(a).localeCompare(sheetDisplayName(b)));
  return selected.flatMap((title) => {
    const sheetId = sheetsById.get(title);
    return sheetId == null ? [] : [{
      title,
      displayTitle: sheetDisplayName(title),
      sheetId,
      description: title.startsWith("M_")
        ? "Mosque profile, published prayer schedules, events and announcements"
        : title === "VISITOR_PROFILES"
          ? "Private visitor names and preferred mosques (synced with consent)"
          : title === "MANAGER_USERS"
            ? "Mosque Manager accounts, verification status and assignments"
            : "Live Firestore dataset — formatted table with frozen header",
    }];
  });
}

async function writeMasterDashboard(
  db: Db,
  sheets: SheetsClient,
  spreadsheetId: string,
  visitorWorkbookId?: string | null,
) {
  const [baseLinks, mosques, verified, managerProfiles, visitors, announcements] = await Promise.all([
    workbookLinks(sheets, spreadsheetId),
    db.collection("mosques").count().get(),
    db.collection("mosques").where("verified", "==", true).count().get(),
    db.collection("users").where("role", "==", "zimmedar").limit(5000).get(),
    db.collection("visitor_profiles").count().get(),
    db.collection("announcements").where("status", "==", "published").count().get(),
  ]);
  const activeManagers = managerProfiles.docs.filter((doc) => doc.data().status === "active").length;
  const separateVisitorWorkbook = visitorWorkbookId && visitorWorkbookId !== spreadsheetId;
  const links: DashboardLink[] = [
    ...baseLinks.filter((link) => !(separateVisitorWorkbook && link.title === "VISITOR_PROFILES")),
    ...(separateVisitorWorkbook ? [{
      title: "PRIVATE_VISITOR_PROFILES",
      displayTitle: "Private Visitor Profiles (separate workbook)",
      sheetId: -1,
      href: spreadsheetUrl(visitorWorkbookId),
      description: "Consent-based visitor names and mosque preferences, stored separately from operations",
    }] : []),
  ];
  await writeWorkbookDashboard(
    sheets,
    spreadsheetId,
    "MASJID CONNECT · CONTROL CENTRE",
    `Live operational workbook · Updated ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Calcutta" })}`,
    links,
    [
      { label: "Total mosques", value: mosques.data().count },
      { label: "Verified mosques", value: verified.data().count },
      { label: "Active Mosque Managers", value: activeManagers },
      { label: "Consented visitor profiles", value: visitors.data().count },
      { label: "Published announcements", value: announcements.data().count },
    ],
  );
}

async function writeSimpleWorkbookDashboard(
  sheets: SheetsClient,
  spreadsheetId: string,
  heading: string,
  description: string,
) {
  const links = await workbookLinks(sheets, spreadsheetId);
  await writeWorkbookDashboard(
    sheets,
    spreadsheetId,
    heading,
    `${description} · Updated ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Calcutta" })}`,
    links,
    [{ label: "Worksheets", value: links.length }],
  );
}

export async function syncVisitorProfilesToSheets(): Promise<boolean> {
  const db = getFirebaseAdminDb();
  if (!db || !isSheetsCredentialConfigured() || sheetsCredentialError()) return false;
  try {
    const sheets = sheetsClient();
    const masterId = configuredMasterSpreadsheetId();
    const visitorWorkbookId = configuredVisitorSpreadsheetId();
    const registry = (await db.collection("integration_settings").doc("google_sheets").get()).data() ?? {};
    const registryId = typeof registry.VISITOR_PROFILES === "string"
      ? registry.VISITOR_PROFILES
      : typeof registry.VISITORS === "string"
        ? registry.VISITORS
        : null;
    const separateVisitorWorkbook = Boolean(visitorWorkbookId && visitorWorkbookId !== masterId);
    const target = visitorWorkbookId
      ? { spreadsheetId: visitorWorkbookId, tab: "VISITOR_PROFILES", separate: separateVisitorWorkbook }
      : masterId
        ? { spreadsheetId: masterId, tab: "VISITOR_PROFILES", separate: false }
        : registryId
          ? { spreadsheetId: registryId, tab: "Data", separate: true }
          : null;
    if (!target) return false;
    const data = await masterData(db, "VISITOR_PROFILES");
    await writeTable(sheets, target.spreadsheetId, target.tab, data.headers, data.rows);
    try {
      if (target.separate) {
        await writeSimpleWorkbookDashboard(
          sheets,
          target.spreadsheetId,
          "PRIVATE VISITOR PROFILES",
          "Consent-based local-first visitor reporting",
        );
      } else if (masterId) {
        await writeMasterDashboard(db, sheets, masterId, visitorWorkbookId);
      }
    } catch (dashboardError) {
      console.error("Visitor dashboard refresh failed", dashboardError instanceof Error ? dashboardError.message : "unknown error");
    }
    return true;
  } catch (error) {
    console.error("Visitor profile Sheets sync failed", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}

export async function getVisitorProfiles(): Promise<VisitorProfile[]> {
  const db = getFirebaseAdminDb();
  if (!db) return [];
  const snapshot = await db.collection("visitor_profiles").limit(1000).get();
  return snapshot.docs.map((doc) => serializeRecord({ id: doc.id, ...doc.data() }) as VisitorProfile);
}

function configuredSpreadsheetId(raw: string | undefined, environmentName: string) {
  const value = raw?.trim();
  if (!value) return null;
  const match = value.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  if (/^https?:\/\//i.test(value)) {
    if (/script\.google\.com\/macros\//i.test(value)) {
      throw new SheetsSyncError(
        `${environmentName} is set to a Google Apps Script web-app URL, not a spreadsheet. Open the actual Google Sheet and copy its docs.google.com/spreadsheets/d/... URL or workbook ID into this variable, then redeploy.`,
        400,
      );
    }
    throw new SheetsSyncError(
      `${environmentName} must be a Google Sheets workbook ID or a https://docs.google.com/spreadsheets/d/... URL. Replace the configured web address and redeploy.`,
      400,
    );
  }
  if (!/^[a-zA-Z0-9-_]{20,200}$/.test(value)) {
    throw new SheetsSyncError(
      `${environmentName} is not a valid Google Sheets workbook ID. Copy the ID from the actual spreadsheet URL and redeploy.`,
      400,
    );
  }
  return value;
}

export function configuredMasterSpreadsheetId() {
  return configuredSpreadsheetId(
    process.env.GOOGLE_SHEETS_MASTER_SPREADSHEET_ID,
    "GOOGLE_SHEETS_MASTER_SPREADSHEET_ID",
  );
}

/**
 * Optional separate workbook for consent-based visitor profiles. This keeps
 * private visitor reporting out of the operational master workbook when the
 * owner configures it. GOOGLE_SHEETS_USERS_SPREADSHEET_ID is accepted as a
 * backwards-compatible alias.
 */
export function configuredVisitorSpreadsheetId() {
  const primary = process.env.GOOGLE_SHEETS_VISITOR_SPREADSHEET_ID;
  if (primary?.trim()) {
    return configuredSpreadsheetId(primary, "GOOGLE_SHEETS_VISITOR_SPREADSHEET_ID");
  }
  return configuredSpreadsheetId(
    process.env.GOOGLE_SHEETS_USERS_SPREADSHEET_ID,
    "GOOGLE_SHEETS_USERS_SPREADSHEET_ID",
  );
}

export function spreadsheetUrl(spreadsheetId: string) {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}`;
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
  let visitorSpreadsheetId: string | null = null;
  let destinationError: string | null = null;
  try {
    masterSpreadsheetId = configuredMasterSpreadsheetId();
  } catch (error) {
    destinationError = error instanceof Error ? error.message : "The destination workbook configuration is invalid.";
    statusErrors.push(destinationError);
  }
  try {
    visitorSpreadsheetId = configuredVisitorSpreadsheetId();
  } catch (error) {
    const message = error instanceof Error ? error.message : "The separate visitor workbook configuration is invalid.";
    destinationError = destinationError ? `${destinationError} ${message}` : message;
    statusErrors.push(message);
  }
  const registryEntries = MASTER_SHEETS.filter((name) => typeof registry[name] === "string");
  return {
    credentialsConfigured: isSheetsCredentialConfigured() && !credentialError,
    credentialError,
    serviceAccountEmail: sheetsServiceAccountEmail(),
    masterSpreadsheetId,
    masterWorkbookUrl: masterSpreadsheetId ? spreadsheetUrl(masterSpreadsheetId) : null,
    visitorSpreadsheetId,
    visitorWorkbookUrl: visitorSpreadsheetId ? spreadsheetUrl(visitorSpreadsheetId) : null,
    destinationError,
    registryEntries,
    destinationConfigured: Boolean(masterSpreadsheetId) || Boolean(visitorSpreadsheetId) || registryEntries.length > 0,
    statusErrors,
    lastSync: lastSync ? serializeRecord(lastSync) : null,
  };
}

export async function syncGoogleSheets(actorId: string, actor?: { email?: string; displayName?: string; role?: string }) {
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
  const visitorWorkbookId = configuredVisitorSpreadsheetId();
  const registrySnap = await db.collection("integration_settings").doc("google_sheets").get();
  const registry = registrySnap.data() ?? {};
  const hasRegistryTarget = MASTER_SHEETS.some((name) => typeof registry[name] === "string");
  if (!masterSpreadsheetId && !visitorWorkbookId && !hasRegistryTarget) {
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
    actorEmail: actor?.email ?? null,
    actorName: actor?.displayName ?? null,
    actorRole: actor?.role ?? null,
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
      const visitorTarget = name === "VISITOR_PROFILES" && visitorWorkbookId
        ? { kind: "master-tab" as const, spreadsheetId: visitorWorkbookId, tab: "VISITOR_PROFILES" }
        : null;
      const target: Target | null = visitorTarget ?? (registryId
        ? { kind: "workbook", spreadsheetId: registryId }
        : masterSpreadsheetId
          ? { kind: "master-tab", spreadsheetId: masterSpreadsheetId, tab: masterTabTitle(name) }
          : null);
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
        if (name === "VISITOR_PROFILES" && visitorWorkbookId && visitorWorkbookId !== masterSpreadsheetId) {
          await writeSimpleWorkbookDashboard(
            sheets,
            target.spreadsheetId,
            "PRIVATE VISITOR PROFILES",
            "Consent-based local-first visitor reporting",
          );
        } else if (target.kind === "workbook") {
          await writeSimpleWorkbookDashboard(sheets, target.spreadsheetId, name, "Private reporting workbook");
        }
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
        if (target.kind === "workbook") {
          const mosqueName = typeof mosque.data().name === "string" ? mosque.data().name : "Mosque";
          await writeSimpleWorkbookDashboard(sheets, target.spreadsheetId, `${mosqueName} · Mosque workbook`, "Mosque-specific reporting workbook");
        }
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

    if (masterSpreadsheetId) {
      try {
        await writeMasterDashboard(db, sheets, masterSpreadsheetId, visitorWorkbookId);
      } catch (error) {
        const message = readableGoogleError(error, masterSpreadsheetId);
        errors.push(`DASHBOARD: ${message}`);
      }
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
      actorEmail: actor?.email ?? null,
      actorName: actor?.displayName ?? null,
      actorRole: actor?.role ?? null,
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
      actorEmail: actor?.email ?? null,
      actorName: actor?.displayName ?? null,
      actorRole: actor?.role ?? null,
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
