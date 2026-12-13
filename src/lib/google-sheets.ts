import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { auth as googleAuthApi, sheets, type sheets_v4 } from "googleapis/build/src/apis/sheets";
import { getFirebaseAdminDb } from "@/lib/firebase-admin";
import { serializeRecord } from "@/lib/server-records";
import { siteUrl } from "@/lib/env";
import { CITY } from "@/lib/data";
import type { Announcement, GlobalEvent, Mosque, MosqueEvent, VisitorProfile } from "@/lib/types";

export const MASTER_SHEETS = [
  "MASTER_MASJID",
  "ZIMMEDAR_USERS",
  "VISITORS",
  "VISITOR_PROFILES",
  "ANNOUNCEMENTS",
  "MANAGER_EVENTS",
  "CITY_EVENTS",
  "PLATFORM_SETTINGS",
  "TEAM_ACCESS",
  "AD_SETTINGS",
  "MANAGER_ACTIVITY",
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
type SheetValue = string | number | boolean;
const TRUSTED_FORMULA = Symbol("MasjidConnectTrustedFormula");
type TrustedFormula = { readonly [TRUSTED_FORMULA]: true; readonly formula: string };
type SheetCell = SheetValue | TrustedFormula;

/**
 * Google Sheets accepts formulas through USER_ENTERED as strings. Sending a
 * `{ formula: ... }` object makes the API reject the whole row with
 * “Invalid values[...]: struct_value”. Trusted formulas therefore use a
 * server-only symbol wrapper and are flattened to scalar strings at the final
 * request boundary. JSON/user input cannot forge that symbol.
 */
function formulaCell(formula: string): TrustedFormula {
  return { [TRUSTED_FORMULA]: true, formula };
}

function hyperlinkCell(url: string, label: string) {
  const safeUrl = url.replace(/"/g, "%22");
  const safeLabel = label.replace(/"/g, "'");
  return formulaCell(`=HYPERLINK("${safeUrl}","${safeLabel}")`);
}

function publicMosqueUrl(id: string) {
  return new URL(`/mosques/${encodeURIComponent(id)}`, siteUrl).toString();
}

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/;
const IST_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})\s*(AM|PM)\s*IST$/i;

/** A sortable, human-readable timestamp for the private workbook, always in IST. */
export function formatSheetTimestamp(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  // Some ICU builds expose noon as "00" with an PM day period. Normalise the
  // twelve-hour clock so the workbook never shows the confusing "00:xx PM".
  const hour = String(Number(part("hour")) % 12 || 12).padStart(2, "0");
  return `${part("year")}-${part("month")}-${part("day")} ${hour}:${part("minute")}:${part("second")} ${part("dayPeriod").toUpperCase()} IST`;
}

/** Converts an IST worksheet timestamp back to an ISO instant for application logic. */
export function parseSheetTimestamp(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (ISO_TIMESTAMP.test(text)) {
    const parsed = new Date(text);
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : text;
  }
  const match = text.match(IST_TIMESTAMP);
  if (match) {
    const [, year, month, day, rawHour, minute, second, period] = match;
    let hour = Number(rawHour) % 12;
    if (period.toUpperCase() === "PM") hour += 12;
    // Asia/Kolkata is UTC+05:30, so subtract that fixed offset to obtain UTC.
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), hour - 5, Number(minute) - 30, Number(second))).toISOString();
  }
  // Preserve plain dates and clock-only cells. Other human-readable timestamps
  // are parsed for backwards compatibility with earlier workbook rows.
  if (/[T ]\d{1,2}:\d{2}/.test(text)) {
    const parsed = new Date(text);
    if (Number.isFinite(parsed.getTime())) return parsed.toISOString();
  }
  return text;
}

export function spreadsheetCell(value: unknown): SheetValue {
  // Only formulaCell() can create this symbol. Any visitor/manager string that
  // looks like a formula is neutralised by cell() instead of being executed.
  if (typeof value === "object" && value !== null && TRUSTED_FORMULA in value) {
    return (value as TrustedFormula).formula;
  }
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
    mapLink: "Google Maps Location",
    googleMapsUrl: "Google Maps Link",
    mosqueOfficialPhone: "Private Official Phone",
    publicContactName: "Public Contact Name",
    publicContactPhone: "Public Contact Phone",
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
    VISITOR_PROFILES: "Visitor Directory",
    VISITOR_ACTIVITY: "Visitor Activity",
    "Visitors & Users": "Visitors & Users",
    Masjids: "Masjids",
    "Manager Directory": "Manager Directory",
    ANNOUNCEMENTS: "Community Announcements",
    MANAGER_EVENTS: "Mosque Events",
    MANAGER_ACTIVITY: "Manager Activity Log",
    PRAYER_LOGS: "Prayer Update History",
    VERIFICATION: "Manager Verification",
    EVENTS: "Community Events",
    CITY_EVENTS: "City Events",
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
  if (value instanceof Date) return formatSheetTimestamp(value);
  if (typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    return formatSheetTimestamp(value.toDate());
  }
  if (typeof value === "object") return JSON.stringify(serializeRecord(value));
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (ISO_TIMESTAMP.test(trimmed)) return formatSheetTimestamp(trimmed);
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
  rows: SheetCell[][],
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

const MOSQUE_DIRECTORY_HEADERS = ["id", "name", "address", "locality", "city", "state", "postalCode", "phone", "latitude", "longitude", "googleMapsUrl", "verified", "active", "zimmedarId", "imamName", "mutawalliName", "maktabAvailable", "maktabDetails", "janazahAvailable", "charpaiAvailable", "charpaiCount", "facilities", "updatedAt", "publicPage", "mapLink", "publicContactName", "publicContactPhone"];

function mosqueDirectoryRow(mosqueId: string, data: FirebaseFirestore.DocumentData): SheetCell[] {
  const lat = typeof data.latitude === "number" ? data.latitude : null;
  const lng = typeof data.longitude === "number" ? data.longitude : null;
  return MOSQUE_DIRECTORY_HEADERS.map((key) => {
    if (key === "id") return mosqueId;
    if (key === "publicPage") return hyperlinkCell(publicMosqueUrl(mosqueId), "Open mosque page");
    if (key === "mapLink") {
      if (typeof data.googleMapsUrl === "string" && data.googleMapsUrl) return hyperlinkCell(data.googleMapsUrl, "Open map");
      return lat != null && lng != null
        ? hyperlinkCell(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`, "Open map")
        : "Not recorded";
    }
    return cell(data[key]);
  });
}

async function masterData(db: Db, name: MasterName): Promise<{ headers: string[]; rows: SheetCell[][] }> {
  switch (name) {
    case "MASTER_MASJID": {
      const docs = (await db.collection("mosques").limit(5000).get()).docs
        .sort((a, b) => String(a.data().name ?? "").localeCompare(String(b.data().name ?? "")));
      const headers = [...MOSQUE_DIRECTORY_HEADERS];
      const rows = docs.map((doc) => mosqueDirectoryRow(doc.id, doc.data()));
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
      // Visitor entries live directly in the private visitor worksheet. They
      // are never mirrored through Firestore.
      const profiles = await readVisitorProfilesFromSheets(5000);
      const headers = visitorSheetHeaders();
      const rows = profiles.map((profile) => visitorSheetRow({
        id: profile.id,
        name: profile.name,
        preferredMosqueId: profile.preferredMosqueId ?? "",
        preferredMosqueName: profile.preferredMosqueName ?? null,
        locale: profile.locale,
        source: profile.source,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
        lastVisitAt: profile.lastVisitAt,
        visitCount: profile.visitCount,
        mostOpenedTab: profile.mostOpenedTab,
        lastMosqueId: profile.lastMosqueId,
        lastMosqueName: profile.lastMosqueName,
        lastTab: profile.lastTab,
        tabSummary: profile.tabSummary,
      }));
      return { headers, rows };
    }
    case "ANNOUNCEMENTS": {
      const announcements = await readAnnouncementsFromSheets({ includeAll: true });
      const headers = ANNOUNCEMENT_HEADERS;
      const rows = announcements.map((item) => directAnnouncementRow({
        id: item.id,
        mosqueId: item.mosqueId ?? "",
        title: item.title,
        body: item.body,
        priority: item.priority,
        status: item.status ?? "published",
        publishedAt: item.publishedAt,
        expiresAt: item.expiresAt ?? "",
      }));
      return { headers, rows };
    }
    case "PRAYER_LOGS": {
      const docs = (await db.collection("prayer_update_logs").limit(5000).get()).docs;
      const headers = ["id", "mosqueId", "date", "oldValues", "newValues", "updatedBy", "actorType", "status", "createdAt"];
      return { headers, rows: rowsFrom(docs, headers) };
    }
    case "VERIFICATION": {
      const docs = (await db.collection("zimmedar_requests").limit(5000).get()).docs;
      const headers = [...VERIFICATION_HEADERS];
      const rows = docs.map((doc) => verificationSheetRow(doc.id, doc.data()));
      return { headers, rows };
    }
    case "CITY_EVENTS": {
      const docs = (await db.collection("global_events").limit(5000).get()).docs;
      return {
        headers: [...GLOBAL_EVENT_HEADERS],
        rows: docs.map((doc) => globalEventRow({ id: doc.id, ...(doc.data() as Omit<DirectGlobalEventInput, "id">) })),
      };
    }
    case "PLATFORM_SETTINGS": {
      const snap = await db.collection("admin_settings").doc("global").get();
      const values: Record<string, unknown> = { ...(snap.data() ?? {}), id: "global" };
      return {
        headers: [...ADMIN_SETTINGS_HEADERS],
        rows: [ADMIN_SETTINGS_HEADERS.map((key) => cell(values[key]))],
      };
    }
    case "AD_SETTINGS": {
      const snap = await db.collection("admin_settings").doc("ads").get();
      const values: Record<string, unknown> = { ...(snap.data() ?? {}), id: "ads" };
      return {
        headers: [...AD_SETTINGS_HEADERS],
        rows: [AD_SETTINGS_HEADERS.map((key) => cell(values[key]))],
      };
    }
    case "TEAM_ACCESS": {
      const docs = (await db.collection("admin_team_members").limit(1000).get()).docs;
      return {
        headers: [...TEAM_ACCESS_HEADERS],
        rows: docs.map((doc) => teamAccessRow(doc.id, doc.data())),
      };
    }
    case "EVENTS": {
      const [managerEvents, global] = await Promise.all([
        readMosqueEventsFromSheets({ includeAll: true }),
        db.collection("global_events").limit(5000).get(),
      ]);
      const headers = ["type", "id", "title", "description", "date", "startTime", "endTime", "venue", "mosqueId", "city", "status", "updatedAt"];
      return {
        headers,
        rows: [
          ...managerEvents.map((event) => headers.map((key) => cell(key === "type" ? "mosque" : (event as unknown as Record<string, unknown>)[key]))),
          ...global.docs.map((doc) => headers.map((key) => cell(key === "type" ? "global" : key === "id" ? doc.id : doc.data()[key]))),
        ],
      };
    }
    case "MANAGER_EVENTS": {
      const events = await readMosqueEventsFromSheets({ includeAll: true });
      const headers = MANAGER_EVENT_HEADERS;
      return { headers, rows: events.map((event) => directEventRow({
        id: event.id,
        mosqueId: event.mosqueId,
        title: event.title,
        description: event.description,
        date: event.date,
        startTime: event.startTime,
        endTime: event.endTime,
        venue: event.venue,
        status: event.status,
      })) };
    }
    case "MANAGER_ACTIVITY": {
      const headers = MANAGER_ACTIVITY_HEADERS;
      const masterId = configuredMasterSpreadsheetId();
      if (!masterId) return { headers, rows: [] };
      try {
        const response = await withRetry(() => sheetsClient().spreadsheets.values.get({
          spreadsheetId: masterId,
          range: `${quoteTab("MANAGER_ACTIVITY")}!A2:I`,
          majorDimension: "ROWS",
        }));
        return { headers, rows: response.data.values ?? [] };
      } catch {
        return { headers, rows: [] };
      }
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
  const [scheduleSnap, logSnap, directEvents, directAnnouncements] = await Promise.all([
    db.collection("prayer_times").where("mosqueId", "==", mosqueId).limit(400).get(),
    db.collection("prayer_update_logs").where("mosqueId", "==", mosqueId).limit(1000).get(),
    readMosqueEventsFromSheets({ mosqueId, includeAll: true }),
    readAnnouncementsFromSheets({ mosqueId, includeAll: true }),
  ]);

  const profileHeaders = [...MOSQUE_DIRECTORY_HEADERS];
  const lat = typeof mosque.latitude === "number" ? mosque.latitude : null;
  const lng = typeof mosque.longitude === "number" ? mosque.longitude : null;
  const profileRows = [profileHeaders.map((key) => {
    if (key === "id") return mosqueId;
    if (key === "publicPage") return hyperlinkCell(publicMosqueUrl(mosqueId), "Open mosque page");
    if (key === "mapLink") {
      if (typeof mosque.googleMapsUrl === "string" && mosque.googleMapsUrl) return hyperlinkCell(mosque.googleMapsUrl, "Open map");
      return lat != null && lng != null
        ? hyperlinkCell(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`, "Open map")
        : "Not recorded";
    }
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
  const eventRows = directEvents.map((event) => [
    cell(event.id),
    cell(event.title),
    cell(event.description),
    cell(event.date),
    cell(event.startTime),
    cell(event.endTime),
    cell(event.venue),
    cell(event.status),
  ]);
  const announcementRows = directAnnouncements.map((item) => [
    cell(item.id),
    cell(item.title),
    cell(item.body),
    cell(item.priority),
    cell(item.status ?? "published"),
    cell(item.publishedAt),
  ]);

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

/**
 * Refreshes one mosque's Google Sheets records directly after a verified
 * manager/admin mutation. This removes the need to queue an approval merely to
 * make the change appear in the workbook.
 */
export async function syncMosqueDirect(mosqueId: string): Promise<boolean> {
  const db = getFirebaseAdminDb();
  if (!db || !isSheetsCredentialConfigured() || sheetsCredentialError()) return false;
  const masterId = configuredMasterSpreadsheetId();
  const mapping = (await db.collection("mosque_sheets").doc(mosqueId).get()).data();
  const target: Target | null = typeof mapping?.spreadsheetId === "string"
    ? { kind: "workbook", spreadsheetId: mapping.spreadsheetId }
    : masterId
      ? { kind: "master-tab", spreadsheetId: masterId, tab: `M_${mosqueId}` }
      : null;
  if (!target) return false;
  try {
    await writeMosqueData(db, sheetsClient(), mosqueId, target);
    // Keep the master directory row current as well as the mosque's own tabs.
    // This is what removes the need for a later manual dashboard sync.
    if (masterId) {
      const mosque = await db.collection("mosques").doc(mosqueId).get();
      if (mosque.exists) {
        await upsertDirectRow(
          masterId,
          "MASTER_MASJID",
          MOSQUE_DIRECTORY_HEADERS,
          mosqueId,
          mosqueDirectoryRow(mosqueId, mosque.data() ?? {}),
        );
      }
    }
    return true;
  } catch (error) {
    console.error("Direct mosque Sheet sync failed", error instanceof Error ? error.message : "unknown error");
    return false;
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

async function hasManagedAppsScriptDashboard(sheets: SheetsClient, spreadsheetId: string) {
  try {
    const response = await withRetry(() => sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${quoteTab("DASHBOARD")}!A1:A90`,
      majorDimension: "COLUMNS",
    }));
    return (response.data.values?.[0] ?? []).some((value) =>
      String(value).startsWith("MC_APPS_SCRIPT_DASHBOARD_V"),
    );
  } catch {
    return false;
  }
}

async function writeWorkbookDashboard(
  sheets: SheetsClient,
  spreadsheetId: string,
  heading: string,
  subheading: string,
  links: DashboardLink[],
  metrics: { label: string; value: string | number }[],
) {
  // The optional Apps Script command centre is the source of truth for the
  // workbook's presentation. Server writes must never overwrite it with a
  // basic fallback dashboard.
  if (await hasManagedAppsScriptDashboard(sheets, spreadsheetId)) return;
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
    ["Generated from the private operational Google Sheets workbook. Use the links above to open each worksheet."],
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
          ? "Visitor name, favourite mosque, visit time and most-opened tab"
          : title === "Visitors & Users"
            ? "Presentation view · live visitor register with favourites and engagement"
            : title === "Masjids"
              ? "Presentation view · complete mosque, imam, manager and facility records"
              : title === "Manager Directory"
                ? "Presentation view · manager identity, contact, verification and assignment"
                : title === "MANAGER_USERS"
            ? "Mosque Manager accounts, verification status and assignments"
            : "Live operational dataset — formatted table with frozen header",
    }];
  });
}

async function writeMasterDashboard(
  db: Db,
  sheets: SheetsClient,
  spreadsheetId: string,
  visitorWorkbookId?: string | null,
) {
  const [baseLinks, mosques, verified, managerProfiles, visitorCount, publishedAnnouncements] = await Promise.all([
    workbookLinks(sheets, spreadsheetId),
    db.collection("mosques").count().get(),
    db.collection("mosques").where("verified", "==", true).count().get(),
    db.collection("users").where("role", "==", "zimmedar").limit(5000).get(),
    countVisitorProfilesInSheets(),
    readAnnouncementsFromSheets({ includeAll: true }).then((items) => items.filter((item) => item.status === "published").length),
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
      { label: "Visitor profiles", value: visitorCount },
      { label: "Published announcements", value: publishedAnnouncements },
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
    `${description} · Updated ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`,
    links,
    [{ label: "Worksheets", value: links.length }],
  );
}

export async function syncVisitorProfilesToSheets(): Promise<boolean> {
  if (!isSheetsCredentialConfigured() || sheetsCredentialError()) return false;
  try {
    const target = directVisitorTarget();
    if (!target) return false;
    const sheets = sheetsClient();
    const profiles = await readVisitorProfilesFromSheets(5000);
    const headers = visitorSheetHeaders();
    const rows = profiles.map((profile) => visitorSheetRow({
      id: profile.id,
      name: profile.name,
      preferredMosqueId: profile.preferredMosqueId ?? "",
      preferredMosqueName: profile.preferredMosqueName ?? null,
      locale: profile.locale,
      source: profile.source,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      lastVisitAt: profile.lastVisitAt,
      visitCount: profile.visitCount,
      mostOpenedTab: profile.mostOpenedTab,
      lastMosqueId: profile.lastMosqueId,
      lastMosqueName: profile.lastMosqueName,
      lastTab: profile.lastTab,
      tabSummary: profile.tabSummary,
    }));
    await writeTable(sheets, target.spreadsheetId, target.tab, headers, rows);
    if (target.separate) {
      await writeSimpleWorkbookDashboard(
        sheets,
        target.spreadsheetId,
        "PRIVATE VISITOR PROFILES",
        "Direct visitor entries · stored in Google Sheets, not Firestore",
      );
    }
    return true;
  } catch (error) {
    console.error("Visitor profile Sheets sync failed", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}

type DirectVisitorProfile = {
  id: string;
  name: string;
  preferredMosqueId: string;
  preferredMosqueName?: string | null;
  locale?: string;
  source?: string;
  createdAt?: string;
  updatedAt?: string;
  lastVisitAt?: string;
  visitCount?: number;
  mostOpenedTab?: string;
  lastMosqueId?: string;
  lastMosqueName?: string;
  lastTab?: string;
  tabSummary?: string;
};

function directVisitorTarget() {
  const visitorId = configuredVisitorSpreadsheetId();
  if (visitorId) return { spreadsheetId: visitorId, tab: "VISITOR_PROFILES", separate: true };
  const masterId = configuredMasterSpreadsheetId();
  if (masterId) return { spreadsheetId: masterId, tab: "VISITOR_PROFILES", separate: false };
  return null;
}

function visitorSheetHeaders() {
  return [
    "id", "name", "preferredMosqueId", "preferredMosqueName", "locale", "source",
    "createdAt", "updatedAt", "preferredMosqueLink", "lastVisitAt", "visitCount",
    "mostOpenedTab", "lastMosqueId", "lastMosqueName", "lastTab", "tabSummary",
  ];
}

export function visitorSheetRow(profile: DirectVisitorProfile): SheetCell[] {
  const now = formatSheetTimestamp(new Date());
  return [
    profile.id,
    profile.name,
    profile.preferredMosqueId,
    profile.preferredMosqueName ?? "Not provided",
    profile.locale ?? "en",
    profile.source ?? "web-entry",
    cell(profile.createdAt ?? now),
    cell(profile.updatedAt ?? now),
    profile.preferredMosqueId
      ? hyperlinkCell(publicMosqueUrl(profile.preferredMosqueId), "Open preferred mosque")
      : "No preference",
    cell(profile.lastVisitAt ?? profile.updatedAt ?? now),
    Number.isFinite(profile.visitCount) ? Number(profile.visitCount) : 0,
    profile.mostOpenedTab ?? profile.lastTab ?? "Home",
    profile.lastMosqueId ?? "",
    profile.lastMosqueName ?? "",
    profile.lastTab ?? "Home",
    profile.tabSummary ?? "",
  ];
}

type WorkbookStructureKind = "master" | "visitor";
type WorkbookStructureTab = { title: string; headers: readonly string[]; color?: typeof SHEET_COLORS.emerald };

const workbookStructureCache = new Map<string, Promise<void>>();

function workbookStructureTabs(kind: WorkbookStructureKind): WorkbookStructureTab[] {
  const visitorTabs: WorkbookStructureTab[] = [
    { title: "DASHBOARD", headers: [], color: SHEET_COLORS.champagne },
    { title: "Visitors & Users", headers: visitorSheetHeaders(), color: SHEET_COLORS.champagne },
    { title: "VISITOR_PROFILES", headers: visitorSheetHeaders(), color: SHEET_COLORS.champagne },
    { title: "VISITOR_ACTIVITY", headers: VISITOR_ACTIVITY_HEADERS, color: SHEET_COLORS.champagne },
  ];
  if (kind === "visitor") return visitorTabs;
  return [
    { title: "DASHBOARD", headers: [], color: SHEET_COLORS.champagne },
    { title: "Visitors & Users", headers: visitorSheetHeaders(), color: SHEET_COLORS.champagne },
    { title: "Masjids", headers: MOSQUE_DIRECTORY_HEADERS, color: SHEET_COLORS.emerald },
    { title: "Manager Directory", headers: MANAGER_USER_HEADERS, color: SHEET_COLORS.emerald },
    { title: "MASTER_MASJID", headers: MOSQUE_DIRECTORY_HEADERS, color: SHEET_COLORS.emerald },
    { title: "MANAGER_USERS", headers: MANAGER_USER_HEADERS, color: SHEET_COLORS.emerald },
    { title: "VISITORS", headers: ["date", "totalEvents", "uniqueInstallations", "events", "updatedAt"], color: SHEET_COLORS.champagne },
    { title: "VISITOR_PROFILES", headers: visitorSheetHeaders(), color: SHEET_COLORS.champagne },
    { title: "VISITOR_ACTIVITY", headers: VISITOR_ACTIVITY_HEADERS, color: SHEET_COLORS.champagne },
    { title: "ANNOUNCEMENTS", headers: ANNOUNCEMENT_HEADERS, color: SHEET_COLORS.emerald },
    { title: "MANAGER_EVENTS", headers: MANAGER_EVENT_HEADERS, color: SHEET_COLORS.emerald },
    { title: "CITY_EVENTS", headers: GLOBAL_EVENT_HEADERS, color: SHEET_COLORS.emerald },
    { title: "PLATFORM_SETTINGS", headers: ADMIN_SETTINGS_HEADERS, color: SHEET_COLORS.slate },
    { title: "TEAM_ACCESS", headers: TEAM_ACCESS_HEADERS, color: SHEET_COLORS.slate },
    { title: "AD_SETTINGS", headers: ["id", "adsWeb", "testMode", "updatedAt", "updatedBy"], color: SHEET_COLORS.slate },
    { title: "MANAGER_ACTIVITY", headers: MANAGER_ACTIVITY_HEADERS, color: SHEET_COLORS.slate },
    { title: "PRAYER_LOGS", headers: ["id", "mosqueId", "date", "oldValues", "newValues", "updatedBy", "actorType", "status", "createdAt"], color: SHEET_COLORS.emerald },
    { title: "VERIFICATION", headers: VERIFICATION_HEADERS, color: SHEET_COLORS.emerald },
    { title: "EVENTS", headers: ["type", "id", "title", "description", "date", "startTime", "endTime", "venue", "mosqueId", "city", "status", "updatedAt"], color: SHEET_COLORS.emerald },
    { title: "NOTIFICATIONS", headers: NOTIFICATION_HEADERS, color: SHEET_COLORS.slate },
    { title: "AUDIT_LOGS", headers: ["id", "actorId", "action", "targetType", "targetId", "oldValues", "newValues", "createdAt"], color: SHEET_COLORS.slate },
    { title: "MONTHLY_REPORTS", headers: ["month", "mosques", "pendingVerifications", "prayerUpdates", "mosqueEvents", "generatedAt"], color: SHEET_COLORS.slate },
    { title: "MOSQUE_ANALYTICS", headers: ["id", "name", "verified", "active", "reliabilityStatus", "daysSincePrayerUpdate", "lastPrayerUpdateAt", "zimmedarId", "publicPage"], color: SHEET_COLORS.emerald },
    { title: "AD_REVENUE_REPORTS", headers: ["id", "status", "note", "createdAt"], color: SHEET_COLORS.slate },
  ];
}

/**
 * Creates every canonical worksheet the first time a private workbook is used.
 * This prevents the old "only VISITOR_PROFILES and VISITOR_ACTIVITY exist"
 * failure when a visitor arrives before the Apps Script/full reconciliation.
 * Existing data rows are never cleared.
 */
async function ensureWorkbookStructure(spreadsheetId: string, kind: WorkbookStructureKind): Promise<void> {
  const cacheKey = `${kind}:${spreadsheetId}`;
  const cached = workbookStructureCache.get(cacheKey);
  if (cached) return cached;
  const task = (async () => {
    const sheets = sheetsClient();
    const tabs = workbookStructureTabs(kind);
    const metadata = await withRetry(() => sheets.spreadsheets.get({
      spreadsheetId,
      fields: "sheets.properties(sheetId,title,gridProperties)",
    }));
    const existing = new Map<string, { sheetId: number; rowCount: number; columnCount: number }>();
    for (const sheet of metadata.data.sheets ?? []) {
      const title = sheet.properties?.title;
      const sheetId = sheet.properties?.sheetId;
      if (!title || sheetId == null) continue;
      existing.set(title, {
        sheetId,
        rowCount: sheet.properties?.gridProperties?.rowCount ?? 0,
        columnCount: sheet.properties?.gridProperties?.columnCount ?? 0,
      });
    }
    const missing = tabs.filter((tab) => !existing.has(tab.title));
    if (missing.length) {
      const response = await withRetry(() => sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: missing.map((tab) => ({
            addSheet: {
              properties: {
                title: tab.title,
                gridProperties: {
                  rowCount: 1000,
                  columnCount: Math.max(10, tab.headers.length + 2),
                },
              },
            },
          })),
        },
      }));
      (response.data.replies ?? []).forEach((reply, index) => {
        const tab = missing[index];
        const sheetId = reply.addSheet?.properties?.sheetId;
        if (!tab || sheetId == null) return;
        existing.set(tab.title, {
          sheetId,
          rowCount: 1000,
          columnCount: Math.max(10, tab.headers.length + 2),
        });
      });
    }

    const headerData = tabs
      .filter((tab) => tab.headers.length > 0)
      .map((tab) => ({
        range: `${quoteTab(tab.title)}!A1`,
        values: [tab.headers.map(humanizeHeader)],
      }));
    if (headerData.length) {
      await withRetry(() => sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: { valueInputOption: "RAW", data: headerData },
      }));
    }

    const requests: sheets_v4.Schema$Request[] = [];
    for (const tab of tabs) {
      const sheet = existing.get(tab.title);
      if (!sheet || tab.title === "DASHBOARD") continue;
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: sheet.sheetId,
            gridProperties: {
              frozenRowCount: 1,
              rowCount: Math.max(sheet.rowCount, 1000),
              columnCount: Math.max(sheet.columnCount, tab.headers.length + 2),
            },
            tabColor: tab.color ?? SHEET_COLORS.emerald,
          },
          fields: "gridProperties(frozenRowCount,rowCount,columnCount),tabColor",
        },
      });
      if (tab.headers.length) {
        requests.push({
          repeatCell: {
            range: { sheetId: sheet.sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: tab.headers.length },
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
        });
        requests.push({
          updateDimensionProperties: {
            range: { sheetId: sheet.sheetId, dimension: "ROWS", startIndex: 0, endIndex: 1 },
            properties: { pixelSize: 40 },
            fields: "pixelSize",
          },
        });
      }
    }
    if (requests.length) {
      await withRetry(() => sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } }));
    }

    await writeSimpleWorkbookDashboard(
      sheets,
      spreadsheetId,
      kind === "master" ? "MASJID CONNECT · CONTROL CENTRE" : "PRIVATE VISITOR PROFILES",
      kind === "master"
        ? "Private operational workbook · automatic structure setup"
        : "Direct visitor entries · private reporting workbook",
    );
  })();
  workbookStructureCache.set(cacheKey, task);
  try {
    await task;
  } catch (error) {
    workbookStructureCache.delete(cacheKey);
    throw error;
  }
}

async function lookupMosqueNameInSheets(mosqueId: string): Promise<string | null> {
  if (!mosqueId) return null;
  try {
    const target = directMasterTarget("MASTER_MASJID");
    const response = await withRetry(() => sheetsClient().spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A2:B`,
      majorDimension: "ROWS",
    }));
    const match = (response.data.values ?? []).find((row) => String(row[0] ?? "") === mosqueId);
    return match && typeof match[1] === "string" && match[1].trim() ? match[1].trim() : null;
  } catch {
    // The visitor profile remains writable even before the mosque directory
    // has been synchronised; an explicit client-provided name can still be used.
    return null;
  }
}

/**
 * Writes a visitor entry directly to the private Google Sheet. This path never
 * opens Firestore: the service account is used only inside the server route.
 */
export async function writeVisitorProfileDirect(profile: DirectVisitorProfile): Promise<{ spreadsheetId: string; tab: string; row: number }> {
  const target = directVisitorTarget();
  if (!target) {
    throw new SheetsSyncError(
      "The visitor Google Sheet is not configured. Set GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL or GOOGLE_SHEETS_MASTER_SPREADSHEET_URL on the server.",
      503,
    );
  }
  const sheets = sheetsClient();
  try {
    await ensureWorkbookStructure(target.spreadsheetId, target.separate ? "visitor" : "master");
  } catch (error) {
    // The visitor row remains the priority; a later admin reconciliation can
    // repair any optional presentation/structure failure.
    console.error("Workbook structure setup failed", error instanceof Error ? error.message : "unknown error");
  }
  const headers = visitorSheetHeaders();
  const displayHeaders = headers.map(humanizeHeader);
  const sheetId = await ensureTab(sheets, target.spreadsheetId, target.tab, displayHeaders, 100);
  const existing = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A2:P`,
    majorDimension: "ROWS",
  }));
  const existingRows = existing.data.values ?? [];
  const existingIndex = existingRows.findIndex((row) => String(row[0]) === profile.id);
  const existingRow = existingIndex >= 0 ? existingRows[existingIndex] : null;
  const previousMosqueId = existingRow ? String(existingRow[2] ?? "") : "";
  const previousMosqueName = existingRow ? String(existingRow[3] ?? "") : "";
  // Keep the existing name only when the favourite mosque itself is unchanged.
  // A new mosque selection must never inherit the previous mosque's name.
  const preferredMosqueName = profile.preferredMosqueName?.trim()
    || (profile.preferredMosqueId && profile.preferredMosqueId === previousMosqueId ? previousMosqueName : "")
    || await lookupMosqueNameInSheets(profile.preferredMosqueId)
    || null;
  const row = visitorSheetRow({
    ...profile,
    preferredMosqueName,
    createdAt: profile.createdAt ?? (existingRow ? String(existingRow[6] ?? "") : undefined),
    lastVisitAt: profile.lastVisitAt ?? (existingRow ? String(existingRow[9] ?? "") || undefined : undefined),
    visitCount: profile.visitCount ?? (existingRow ? Number(existingRow[10] ?? 0) || undefined : undefined),
    mostOpenedTab: profile.mostOpenedTab ?? (existingRow ? String(existingRow[11] ?? "") || undefined : undefined),
    lastMosqueId: profile.lastMosqueId ?? (existingRow ? String(existingRow[12] ?? "") || undefined : undefined),
    lastMosqueName: profile.lastMosqueName ?? (existingRow ? String(existingRow[13] ?? "") || undefined : undefined),
    lastTab: profile.lastTab ?? (existingRow ? String(existingRow[14] ?? "") || undefined : undefined),
    tabSummary: profile.tabSummary ?? (existingRow ? String(existingRow[15] ?? "") || undefined : undefined),
    updatedAt: new Date().toISOString(),
  });
  let rowNumber: number;
  if (existingIndex >= 0) {
    rowNumber = existingIndex + 2;
    await withRetry(() => sheets.spreadsheets.values.update({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A${rowNumber}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [row.map(spreadsheetCell)] },
    }));
  } else {
    const response = await withRetry(() => sheets.spreadsheets.values.append({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A:A`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row.map(spreadsheetCell)] },
    }));
    const updatedRange = response.data.updates?.updatedRange ?? "";
    const match = updatedRange.match(/!A(\d+)/);
    rowNumber = match ? Number(match[1]) : existingRows.length + 2;
  }
  if (existingIndex < 0) {
    try {
      await formatTable(sheets, target.spreadsheetId, sheetId, displayHeaders, Math.max(rowNumber - 1, 1));
      if (target.separate) {
        await writeSimpleWorkbookDashboard(
          sheets,
          target.spreadsheetId,
          "PRIVATE VISITOR PROFILES",
          "Direct visitor entries · stored in Google Sheets, not Firestore",
        );
      }
    } catch (dashboardError) {
      console.error("Visitor sheet formatting failed", dashboardError instanceof Error ? dashboardError.message : "unknown error");
    }
  }
  return { spreadsheetId: target.spreadsheetId, tab: target.tab, row: rowNumber };
}

export interface VisitorActivityInput {
  id: string;
  tab: string;
  newSession?: boolean;
  tabCounts?: Record<string, number>;
  mosqueId?: string;
  mosqueName?: string;
}

const VISITOR_ACTIVITY_HEADERS = [
  "visitorId", "name", "tab", "mosqueId", "mosqueName", "newSession", "occurredAt",
] as const;

/**
 * Records an anonymous-in-public visit against the existing visitor row. The
 * activity sheet stays private; it only helps the Super Admin understand which
 * sections are useful. No precise location or advertising profile is stored.
 */
export async function recordVisitorActivityDirect(input: VisitorActivityInput): Promise<boolean> {
  const target = directVisitorTarget();
  if (!target) return false;
  const sheets = sheetsClient();
  await prepareWorkbookStructureForDirectWrite(target.spreadsheetId);
  const headers = visitorSheetHeaders();
  await ensureTab(sheets, target.spreadsheetId, target.tab, headers.map(humanizeHeader), 100);
  const response = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A2:P`,
    majorDimension: "ROWS",
  }));
  const rows = response.data.values ?? [];
  const index = rows.findIndex((row) => String(row[0]) === input.id);
  if (index < 0) return false;
  const rowNumber = index + 2;
  const existing = rows[index];
  const now = new Date().toISOString();
  const previousCount = Math.max(0, Number(existing[10] ?? 0) || 0);
  const counts = Object.entries(input.tabCounts ?? {})
    .filter(([label, count]) => label.trim() && Number.isFinite(count) && count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const mostOpenedTab = counts[0]?.[0] || input.tab;
  const tabSummary = counts.slice(0, 6).map(([label, count]) => `${label}: ${count}`).join(" · ");
  const profile: DirectVisitorProfile = {
    id: input.id,
    name: String(existing[1] ?? ""),
    preferredMosqueId: String(existing[2] ?? ""),
    preferredMosqueName: String(existing[3] ?? "") || null,
    locale: String(existing[4] ?? "en"),
    source: String(existing[5] ?? "web-entry"),
    createdAt: String(existing[6] ?? now),
    updatedAt: now,
    lastVisitAt: now,
    visitCount: previousCount + (input.newSession ? 1 : 0),
    mostOpenedTab,
    lastMosqueId: input.mosqueId ?? (String(existing[12] ?? "") || undefined),
    lastMosqueName: input.mosqueName ?? (String(existing[13] ?? "") || undefined),
    lastTab: input.tab,
    tabSummary,
  };
  const values = visitorSheetRow(profile);
  await withRetry(() => sheets.spreadsheets.values.update({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A${rowNumber}:P${rowNumber}`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [values.map(spreadsheetCell)] },
  }));

  const activitySheetId = await ensureTab(
    sheets,
    target.spreadsheetId,
    "VISITOR_ACTIVITY",
    VISITOR_ACTIVITY_HEADERS.map(humanizeHeader),
    100,
  );
  await withRetry(() => sheets.spreadsheets.values.append({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab("VISITOR_ACTIVITY")}!A:A`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: {
      values: [[
        input.id,
        profile.name,
        input.tab,
        input.mosqueId ?? "",
        input.mosqueName ?? "",
        input.newSession === true,
        now,
      ].map(spreadsheetCell)],
    },
  }));
  if (activitySheetId != null) {
    try {
      await formatTable(sheets, target.spreadsheetId, activitySheetId, VISITOR_ACTIVITY_HEADERS.map(humanizeHeader), 1);
    } catch {
      // Activity formatting is optional; the recorded row remains valid.
    }
  }
  return true;
}

export async function readVisitorProfilesFromSheets(limit = 1000, strict = false): Promise<VisitorProfile[]> {
  try {
    const target = directVisitorTarget();
    if (!target) return [];
    const sheets = sheetsClient();
    const headers = visitorSheetHeaders();
    const response = await withRetry(() => sheets.spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A2:Z`,
      majorDimension: "ROWS",
    }));
    return (response.data.values ?? []).slice(0, limit).map((row) => ({
      id: String(row[headers.indexOf("id")] ?? ""),
      name: String(row[headers.indexOf("name")] ?? ""),
      preferredMosqueId: String(row[headers.indexOf("preferredMosqueId")] ?? "") || undefined,
      preferredMosqueName: String(row[headers.indexOf("preferredMosqueName")] ?? "") || undefined,
      locale: (["en", "ur", "ar"].includes(String(row[headers.indexOf("locale")])) ? String(row[headers.indexOf("locale")]) : "en") as "en" | "ur" | "ar",
      source: String(row[headers.indexOf("source")] ?? "") || undefined,
      createdAt: parseSheetTimestamp(row[headers.indexOf("createdAt")]) || undefined,
      updatedAt: parseSheetTimestamp(row[headers.indexOf("updatedAt")]) || undefined,
      lastVisitAt: parseSheetTimestamp(row[headers.indexOf("lastVisitAt")]) || undefined,
      visitCount: Number(row[headers.indexOf("visitCount")] ?? 0) || 0,
      mostOpenedTab: String(row[headers.indexOf("mostOpenedTab")] ?? "") || undefined,
      lastMosqueId: String(row[headers.indexOf("lastMosqueId")] ?? "") || undefined,
      lastMosqueName: String(row[headers.indexOf("lastMosqueName")] ?? "") || undefined,
      lastTab: String(row[headers.indexOf("lastTab")] ?? "") || undefined,
      tabSummary: String(row[headers.indexOf("tabSummary")] ?? "") || undefined,
    })).filter((profile) => profile.id && profile.name);
  } catch (error) {
    if (strict) throw error;
    console.error("Unable to read visitor sheet", error instanceof Error ? error.message : "unknown error");
    return [];
  }
}

function sheetBoolean(value: unknown) {
  return value === true || String(value).trim().toLowerCase() === "true";
}

function sheetNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function sheetList(value: unknown) {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }
}

/**
 * Reads manager identity and assignment details directly from the restricted
 * workbook for Super Admin dashboards. It intentionally bypasses Firestore so
 * the reporting surface reflects the operational Sheets record.
 */
export async function readManagerUsersFromSheets(limit = 1000, strict = false): Promise<Array<{
  id: string;
  displayName?: string;
  email?: string;
  emailVerified?: boolean;
  mobilePrivate?: string;
  role?: string;
  status?: string;
  mosqueId?: string;
  approvedAt?: string;
  nextVerificationAt?: string;
  updatedAt?: string;
}>> {
  try {
    const target = directMasterTarget("MANAGER_USERS");
    const response = await withRetry(() => sheetsClient().spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A2:M`,
      majorDimension: "ROWS",
    }));
    const index = Object.fromEntries(MANAGER_USER_HEADERS.map((header, position) => [header, position]));
    return (response.data.values ?? []).slice(0, limit).flatMap((row) => {
      const id = String(row[index.id] ?? "").trim();
      if (!id) return [];
      const value = (key: keyof typeof index) => String(row[index[key]] ?? "").trim();
      return [{
        id,
        displayName: value("displayName") || undefined,
        email: value("email") || undefined,
        emailVerified: sheetBoolean(row[index.emailVerified]),
        mobilePrivate: value("mobilePrivate") || undefined,
        role: value("role") || undefined,
        status: value("status") || undefined,
        mosqueId: value("mosqueId") || undefined,
        approvedAt: parseSheetTimestamp(value("approvedAt")) || undefined,
        nextVerificationAt: parseSheetTimestamp(value("nextVerificationAt")) || undefined,
        updatedAt: parseSheetTimestamp(value("updatedAt")) || undefined,
      }];
    });
  } catch (error) {
    if (strict) throw error;
    console.error("Unable to read manager users from Google Sheets", error instanceof Error ? error.message : "unknown error");
    return [];
  }
}

/** Reads the complete public-safe mosque directory record directly from Sheets. */
export async function readMosquesFromSheets(limit = 5000, strict = false): Promise<Mosque[]> {
  try {
    const target = directMasterTarget("MASTER_MASJID");
    const response = await withRetry(() => sheetsClient().spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A2:AC`,
      majorDimension: "ROWS",
    }));
    const index = Object.fromEntries(MOSQUE_DIRECTORY_HEADERS.map((header, position) => [header, position]));
    return (response.data.values ?? []).slice(0, limit).flatMap((row) => {
      const id = String(row[index.id] ?? "").trim();
      const name = String(row[index.name] ?? "").trim();
      if (!id || !name) return [];
      const value = (key: keyof typeof index) => String(row[index[key]] ?? "").trim();
      const latitude = sheetNumber(row[index.latitude]);
      const longitude = sheetNumber(row[index.longitude]);
      return [{
        id,
        name,
        address: value("address"),
        locality: value("locality"),
        city: value("city"),
        state: value("state"),
        postalCode: value("postalCode") || undefined,
        phone: value("phone") || undefined,
        latitude,
        longitude,
        googleMapsUrl: value("googleMapsUrl") || undefined,
        verified: sheetBoolean(row[index.verified]),
        active: sheetBoolean(row[index.active]),
        zimmedarId: value("zimmedarId") || undefined,
        imamName: value("imamName") || undefined,
        mutawalliName: value("mutawalliName") || undefined,
        maktabAvailable: sheetBoolean(row[index.maktabAvailable]),
        maktabDetails: value("maktabDetails") || undefined,
        janazahAvailable: sheetBoolean(row[index.janazahAvailable]),
        charpaiAvailable: sheetBoolean(row[index.charpaiAvailable]),
        charpaiCount: sheetNumber(row[index.charpaiCount]),
        facilities: sheetList(row[index.facilities]),
        publicContactName: value("publicContactName") || undefined,
        publicContactPhone: value("publicContactPhone") || undefined,
        updatedAt: parseSheetTimestamp(value("updatedAt")) || undefined,
      }];
    });
  } catch (error) {
    if (strict) throw error;
    console.error("Unable to read mosque directory from Google Sheets", error instanceof Error ? error.message : "unknown error");
    return [];
  }
}

export async function deleteVisitorProfileFromSheets(id: string): Promise<boolean> {
  const target = directVisitorTarget();
  if (!target) return false;
  const sheets = sheetsClient();
  const metadata = await withRetry(() => sheets.spreadsheets.get({
    spreadsheetId: target.spreadsheetId,
    fields: "sheets.properties(sheetId,title)",
  }));
  const sheetId = metadata.data.sheets?.find((sheet) => sheet.properties?.title === target.tab)?.properties?.sheetId;
  if (sheetId == null) return false;
  const response = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A2:A`,
    majorDimension: "COLUMNS",
  }));
  const ids = response.data.values?.[0] ?? [];
  const index = ids.findIndex((value) => String(value) === id);
  if (index < 0) return false;
  await withRetry(() => sheets.spreadsheets.batchUpdate({
    spreadsheetId: target.spreadsheetId,
    requestBody: {
      requests: [{
        deleteDimension: {
          range: { sheetId, dimension: "ROWS", startIndex: index + 1, endIndex: index + 2 },
        },
      }],
    },
  }));
  // Remove the visitor's private activity rows as well, so a deletion request
  // does not leave a name/visitor-ID trail in the activity worksheet.
  const activity = metadata.data.sheets?.find((sheet) => sheet.properties?.title === "VISITOR_ACTIVITY");
  const activitySheetId = activity?.properties?.sheetId;
  if (activitySheetId != null) {
    const activityRows = await withRetry(() => sheets.spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab("VISITOR_ACTIVITY")}!A2:A`,
      majorDimension: "COLUMNS",
    }));
    const ids = activityRows.data.values?.[0] ?? [];
    const indexes = ids.flatMap((value, index) => String(value) === id ? [index + 1] : []).sort((a, b) => b - a);
    for (const rowIndex of indexes) {
      await withRetry(() => sheets.spreadsheets.batchUpdate({
        spreadsheetId: target.spreadsheetId,
        requestBody: {
          requests: [{
            deleteDimension: {
              range: { sheetId: activitySheetId, dimension: "ROWS", startIndex: rowIndex, endIndex: rowIndex + 1 },
            },
          }],
        },
      }));
    }
  }
  return true;
}

export async function countVisitorProfilesInSheets(): Promise<number> {
  try {
    const target = directVisitorTarget();
    if (!target) return 0;
    const sheets = sheetsClient();
    const response = await withRetry(() => sheets.spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A2:A`,
      majorDimension: "COLUMNS",
    }));
    return response.data.values?.[0]?.filter(Boolean).length ?? 0;
  } catch {
    return 0;
  }
}


const ANNOUNCEMENT_HEADERS = [
  "id",
  "mosqueId",
  "title",
  "body",
  "priority",
  "status",
  "publishedAt",
  "expiresAt",
  "createdBy",
  "createdAt",
  "updatedAt",
];

const MANAGER_ACTIVITY_HEADERS = [
  "id",
  "timestamp",
  "actorId",
  "actorName",
  "mosqueId",
  "action",
  "targetType",
  "targetId",
  "details",
];

export interface DirectAnnouncementInput {
  id: string;
  mosqueId?: string | null;
  title: string;
  body: string;
  priority: "normal" | "important" | "emergency";
  status: "published" | "draft" | "archived";
  publishedAt: string;
  expiresAt?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

function directMasterTarget(tab: string) {
  const spreadsheetId = configuredMasterSpreadsheetId();
  if (!spreadsheetId) {
    throw new SheetsSyncError(
      "The operational Google Sheet is not configured. Set GOOGLE_SHEETS_MASTER_SPREADSHEET_URL on the server.",
      503,
    );
  }
  return { spreadsheetId, tab };
}

function directAnnouncementRow(input: DirectAnnouncementInput): SheetCell[] {
  return [
    input.id,
    input.mosqueId ?? "",
    input.title,
    input.body,
    input.priority,
    input.status,
    cell(input.publishedAt),
    cell(input.expiresAt ?? ""),
    input.createdBy ?? "",
    cell(input.createdAt ?? input.publishedAt),
    cell(input.updatedAt ?? input.publishedAt),
  ];
}

function announcementFromRow(row: unknown[]): Announcement | null {
  const value = (index: number) => String(row[index] ?? "").trim();
  const id = value(ANNOUNCEMENT_HEADERS.indexOf("id"));
  const title = value(ANNOUNCEMENT_HEADERS.indexOf("title"));
  if (!id || !title) return null;
  const priority = value(ANNOUNCEMENT_HEADERS.indexOf("priority"));
  const status = value(ANNOUNCEMENT_HEADERS.indexOf("status"));
  return {
    id,
    ...(value(ANNOUNCEMENT_HEADERS.indexOf("mosqueId")) ? { mosqueId: value(ANNOUNCEMENT_HEADERS.indexOf("mosqueId")) } : {}),
    title,
    body: value(ANNOUNCEMENT_HEADERS.indexOf("body")),
    priority: priority === "important" || priority === "emergency" ? priority : "normal",
    status: status === "draft" || status === "archived" ? status : "published",
    publishedAt: parseSheetTimestamp(value(ANNOUNCEMENT_HEADERS.indexOf("publishedAt"))) || new Date(0).toISOString(),
    ...(value(ANNOUNCEMENT_HEADERS.indexOf("expiresAt")) ? { expiresAt: parseSheetTimestamp(value(ANNOUNCEMENT_HEADERS.indexOf("expiresAt"))) } : {}),
    ...(value(ANNOUNCEMENT_HEADERS.indexOf("createdBy")) ? { createdBy: value(ANNOUNCEMENT_HEADERS.indexOf("createdBy")) } : {}),
    ...(value(ANNOUNCEMENT_HEADERS.indexOf("createdAt")) ? { createdAt: parseSheetTimestamp(value(ANNOUNCEMENT_HEADERS.indexOf("createdAt"))) } : {}),
    ...(value(ANNOUNCEMENT_HEADERS.indexOf("updatedAt")) ? { updatedAt: parseSheetTimestamp(value(ANNOUNCEMENT_HEADERS.indexOf("updatedAt"))) } : {}),
  };
}

/**
 * Writes manager/admin announcements straight to the operational workbook.
 * No Firestore announcement document, sync queue or approval record is created.
 */
export async function writeAnnouncementDirect(input: DirectAnnouncementInput): Promise<{ spreadsheetId: string; tab: string; row: number }> {
  const target = directMasterTarget("ANNOUNCEMENTS");
  const sheets = sheetsClient();
  await prepareWorkbookStructureForDirectWrite(target.spreadsheetId);
  const displayHeaders = ANNOUNCEMENT_HEADERS.map(humanizeHeader);
  const sheetId = await ensureTab(sheets, target.spreadsheetId, target.tab, displayHeaders, 100);
  const existing = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A2:A`,
    majorDimension: "COLUMNS",
  }));
  const ids = existing.data.values?.[0] ?? [];
  const index = ids.findIndex((value) => String(value) === input.id);
  const row = directAnnouncementRow(input);
  let rowNumber: number;
  if (index >= 0) {
    rowNumber = index + 2;
    await withRetry(() => sheets.spreadsheets.values.update({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A${rowNumber}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [row.map(spreadsheetCell)] },
    }));
  } else {
    const response = await withRetry(() => sheets.spreadsheets.values.append({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A:A`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row.map(spreadsheetCell)] },
    }));
    const match = (response.data.updates?.updatedRange ?? "").match(/!A(\d+)/);
    rowNumber = match ? Number(match[1]) : ids.length + 2;
  }
  if (sheetId != null) {
    try {
      await formatTable(sheets, target.spreadsheetId, sheetId, displayHeaders, Math.max(rowNumber - 1, 1));
    } catch (error) {
      console.error("Announcement sheet formatting failed", error instanceof Error ? error.message : "unknown error");
    }
  }
  return { spreadsheetId: target.spreadsheetId, tab: target.tab, row: rowNumber };
}

export async function readAnnouncementsFromSheets(options: { mosqueId?: string; includeAll?: boolean; strict?: boolean } = {}): Promise<Announcement[]> {
  try {
    const target = directMasterTarget("ANNOUNCEMENTS");
    const sheets = sheetsClient();
    const response = await withRetry(() => sheets.spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A2:K`,
      majorDimension: "ROWS",
    }));
    const now = Date.now();
    return (response.data.values ?? [])
      .map((row) => announcementFromRow(row))
      .filter((item): item is Announcement => Boolean(item))
      .filter((item) => options.includeAll || (
        item.status === "published"
        && (!item.expiresAt || new Date(item.expiresAt).getTime() > now)
      ))
      .filter((item) => !options.mosqueId || item.mosqueId === options.mosqueId)
      .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
  } catch (error) {
    console.error("Unable to read announcements from Google Sheets", error instanceof Error ? error.message : "unknown error");
    if (options.strict) throw error;
    return [];
  }
}

export async function updateAnnouncementStatusDirect(id: string, status: "published" | "draft" | "archived"): Promise<boolean> {
  const target = directMasterTarget("ANNOUNCEMENTS");
  const sheets = sheetsClient();
  const response = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A2:A`,
    majorDimension: "COLUMNS",
  }));
  const ids = response.data.values?.[0] ?? [];
  const index = ids.findIndex((value) => String(value) === id);
  if (index < 0) return false;
  const rowNumber = index + 2;
  const now = new Date().toISOString();
  // Update only the status/publish/update cells so audit columns written by
  // the manager remain intact.
  const data: { range: string; values: SheetCell[][] }[] = [
    { range: `${quoteTab(target.tab)}!F${rowNumber}`, values: [[status]] },
    { range: `${quoteTab(target.tab)}!K${rowNumber}`, values: [[spreadsheetCell(now)]] },
  ];
  if (status === "published") {
    data.push({ range: `${quoteTab(target.tab)}!G${rowNumber}`, values: [[spreadsheetCell(now)]] });
  }
  await withRetry(() => sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: target.spreadsheetId,
    requestBody: { valueInputOption: "USER_ENTERED", data },
  }));
  return true;
}


/** Deletes one manager-owned row from a direct operational worksheet. */
async function deleteDirectRow(tab: string, id: string): Promise<boolean> {
  const target = directMasterTarget(tab);
  const sheets = sheetsClient();
  const metadata = await withRetry(() => sheets.spreadsheets.get({
    spreadsheetId: target.spreadsheetId,
    fields: "sheets.properties(sheetId,title)",
  }));
  const sheetId = metadata.data.sheets
    ?.find((sheet) => sheet.properties?.title === target.tab)
    ?.properties?.sheetId;
  if (sheetId == null) return false;
  const response = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A2:A`,
    majorDimension: "COLUMNS",
  }));
  const ids = response.data.values?.[0] ?? [];
  const index = ids.findIndex((value) => String(value) === id);
  if (index < 0) return false;
  await withRetry(() => sheets.spreadsheets.batchUpdate({
    spreadsheetId: target.spreadsheetId,
    requestBody: {
      requests: [{
        deleteDimension: {
          range: { sheetId, dimension: "ROWS", startIndex: index + 1, endIndex: index + 2 },
        },
      }],
    },
  }));
  // Remove the visitor's private activity rows as well, so a deletion request
  // does not leave a name/visitor-ID trail in the activity worksheet.
  const activity = metadata.data.sheets?.find((sheet) => sheet.properties?.title === "VISITOR_ACTIVITY");
  const activitySheetId = activity?.properties?.sheetId;
  if (activitySheetId != null) {
    const activityRows = await withRetry(() => sheets.spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab("VISITOR_ACTIVITY")}!A2:A`,
      majorDimension: "COLUMNS",
    }));
    const ids = activityRows.data.values?.[0] ?? [];
    const indexes = ids.flatMap((value, index) => String(value) === id ? [index + 1] : []).sort((a, b) => b - a);
    for (const rowIndex of indexes) {
      await withRetry(() => sheets.spreadsheets.batchUpdate({
        spreadsheetId: target.spreadsheetId,
        requestBody: {
          requests: [{
            deleteDimension: {
              range: { sheetId: activitySheetId, dimension: "ROWS", startIndex: rowIndex, endIndex: rowIndex + 1 },
            },
          }],
        },
      }));
    }
  }
  return true;
}

export async function deleteAnnouncementDirect(id: string): Promise<boolean> {
  return deleteDirectRow("ANNOUNCEMENTS", id);
}

/** Appends an audit record for direct-to-Sheets manager actions. */
export async function recordManagerActivityDirect(input: {
  actorId: string;
  actorName?: string | null;
  mosqueId: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: unknown;
}): Promise<void> {
  try {
    const target = directMasterTarget("MANAGER_ACTIVITY");
    const sheets = sheetsClient();
    await prepareWorkbookStructureForDirectWrite(target.spreadsheetId);
    const displayHeaders = MANAGER_ACTIVITY_HEADERS.map(humanizeHeader);
    await ensureTab(sheets, target.spreadsheetId, target.tab, displayHeaders, 100);
    await withRetry(() => sheets.spreadsheets.values.append({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A:A`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [[
          `activity-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          new Date().toISOString(),
          input.actorId,
          input.actorName ?? "",
          input.mosqueId,
          input.action,
          input.targetType,
          input.targetId,
          input.details == null ? "" : JSON.stringify(input.details),
        ].map(spreadsheetCell)],
      },
    }));
  } catch (error) {
    // The announcement write is already durable; report the audit mirror
    // failure in server logs rather than returning a false publication failure.
    console.error("Manager activity sheet write failed", error instanceof Error ? error.message : "unknown error");
  }
}


const MANAGER_EVENT_HEADERS = [
  "id",
  "mosqueId",
  "title",
  "description",
  "date",
  "startTime",
  "endTime",
  "venue",
  "status",
  "createdBy",
  "createdAt",
  "updatedAt",
];

export interface DirectMosqueEventInput {
  id: string;
  mosqueId: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime?: string | null;
  venue: string;
  status: "published" | "draft" | "archived";
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

function directEventRow(input: DirectMosqueEventInput): SheetCell[] {
  const now = formatSheetTimestamp(new Date());
  return [
    input.id,
    input.mosqueId,
    input.title,
    input.description,
    input.date,
    input.startTime,
    input.endTime ?? "",
    input.venue,
    input.status,
    input.createdBy ?? "",
    cell(input.createdAt ?? now),
    cell(input.updatedAt ?? now),
  ];
}

function eventFromRow(row: unknown[]): MosqueEvent | null {
  const value = (index: number) => String(row[index] ?? "").trim();
  const id = value(MANAGER_EVENT_HEADERS.indexOf("id"));
  const mosqueId = value(MANAGER_EVENT_HEADERS.indexOf("mosqueId"));
  const title = value(MANAGER_EVENT_HEADERS.indexOf("title"));
  if (!id || !mosqueId || !title) return null;
  const status = value(MANAGER_EVENT_HEADERS.indexOf("status"));
  return {
    id,
    mosqueId,
    title,
    description: value(MANAGER_EVENT_HEADERS.indexOf("description")),
    date: value(MANAGER_EVENT_HEADERS.indexOf("date")),
    startTime: value(MANAGER_EVENT_HEADERS.indexOf("startTime")),
    ...(value(MANAGER_EVENT_HEADERS.indexOf("endTime")) ? { endTime: value(MANAGER_EVENT_HEADERS.indexOf("endTime")) } : {}),
    venue: value(MANAGER_EVENT_HEADERS.indexOf("venue")),
    status: status === "draft" || status === "archived" ? status : "published",
  };
}

/** Writes manager-owned mosque events directly to Google Sheets. */
export async function writeMosqueEventDirect(input: DirectMosqueEventInput) {
  const target = directMasterTarget("MANAGER_EVENTS");
  const sheets = sheetsClient();
  await prepareWorkbookStructureForDirectWrite(target.spreadsheetId);
  const headers = MANAGER_EVENT_HEADERS;
  const displayHeaders = headers.map(humanizeHeader);
  const sheetId = await ensureTab(sheets, target.spreadsheetId, target.tab, displayHeaders, 100);
  const response = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A2:L`,
    majorDimension: "ROWS",
  }));
  const rows = response.data.values ?? [];
  const index = rows.findIndex((row) => String(row[0]) === input.id);
  const row = directEventRow(input);
  let rowNumber: number;
  if (index >= 0) {
    rowNumber = index + 2;
    await withRetry(() => sheets.spreadsheets.values.update({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A${rowNumber}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [row.map(spreadsheetCell)] },
    }));
  } else {
    const appended = await withRetry(() => sheets.spreadsheets.values.append({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A:A`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row.map(spreadsheetCell)] },
    }));
    const match = (appended.data.updates?.updatedRange ?? "").match(/!A(\d+)/);
    rowNumber = match ? Number(match[1]) : rows.length + 2;
  }
  if (index < 0 && sheetId != null) {
    try {
      await formatTable(sheets, target.spreadsheetId, sheetId, displayHeaders, Math.max(rowNumber - 1, 1));
    } catch (error) {
      console.error("Event sheet formatting failed", error instanceof Error ? error.message : "unknown error");
    }
  }
  return { spreadsheetId: target.spreadsheetId, tab: target.tab, row: rowNumber };
}

export async function readMosqueEventsFromSheets(options: { mosqueId?: string; includeAll?: boolean; strict?: boolean } = {}) {
  try {
    const target = directMasterTarget("MANAGER_EVENTS");
    const sheets = sheetsClient();
    const response = await withRetry(() => sheets.spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A2:L`,
      majorDimension: "ROWS",
    }));
    return (response.data.values ?? [])
      .map((row) => eventFromRow(row))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .filter((item) => options.includeAll || item.status === "published")
      .filter((item) => !options.mosqueId || item.mosqueId === options.mosqueId)
      .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  } catch (error) {
    console.error("Unable to read manager events from Google Sheets", error instanceof Error ? error.message : "unknown error");
    if (options.strict) throw error;
    return [];
  }
}

export async function updateMosqueEventStatusDirect(id: string, status: "published" | "draft" | "archived"): Promise<boolean> {
  const target = directMasterTarget("MANAGER_EVENTS");
  const sheets = sheetsClient();
  const response = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId: target.spreadsheetId,
    range: `${quoteTab(target.tab)}!A2:A`,
    majorDimension: "COLUMNS",
  }));
  const ids = response.data.values?.[0] ?? [];
  const index = ids.findIndex((value) => String(value) === id);
  if (index < 0) return false;
  const rowNumber = index + 2;
  await withRetry(() => sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: target.spreadsheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data: [
        { range: `${quoteTab(target.tab)}!I${rowNumber}`, values: [[status]] },
        { range: `${quoteTab(target.tab)}!L${rowNumber}`, values: [[spreadsheetCell(new Date())]] },
      ],
    },
  }));
  return true;
}

export async function deleteMosqueEventDirect(id: string): Promise<boolean> {
  return deleteDirectRow("MANAGER_EVENTS", id);
}

export async function getVisitorProfiles(): Promise<VisitorProfile[]> {
  return readVisitorProfilesFromSheets(1000);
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
  // New URL-based configuration takes precedence so the old workbook can be
  // retired without leaving a stale ID behind in the deployment.
  const raw = process.env.GOOGLE_SHEETS_MASTER_SPREADSHEET_URL
    || process.env.GOOGLE_SHEETS_MASTER_URL
    || process.env.GOOGLE_SHEETS_MASTER_SPREADSHEET_ID;
  const environmentName = process.env.GOOGLE_SHEETS_MASTER_SPREADSHEET_URL
    ? "GOOGLE_SHEETS_MASTER_SPREADSHEET_URL"
    : process.env.GOOGLE_SHEETS_MASTER_URL
      ? "GOOGLE_SHEETS_MASTER_URL"
      : "GOOGLE_SHEETS_MASTER_SPREADSHEET_ID";
  return configuredSpreadsheetId(raw, environmentName);
}

/**
 * Optional separate workbook for compulsory visitor name/favourite-mosque
 * entries. This keeps private visitor reporting out of the operational master
 * workbook when the owner configures it. GOOGLE_SHEETS_USERS_SPREADSHEET_ID is
 * accepted as a backwards-compatible alias.
 */
export function configuredVisitorSpreadsheetId() {
  const candidates = [
    [process.env.GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL, "GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL"],
    [process.env.GOOGLE_SHEETS_VISITOR_URL, "GOOGLE_SHEETS_VISITOR_URL"],
    [process.env.GOOGLE_SHEETS_VISITOR_SPREADSHEET_ID, "GOOGLE_SHEETS_VISITOR_SPREADSHEET_ID"],
    [process.env.GOOGLE_SHEETS_USERS_SPREADSHEET_ID, "GOOGLE_SHEETS_USERS_SPREADSHEET_ID"],
  ] as const;
  const selected = candidates.find(([value]) => value?.trim());
  if (!selected) return null;
  return configuredSpreadsheetId(selected[0], selected[1]);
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
  const workbookSheets = async (spreadsheetId: string | null) => {
    if (!spreadsheetId) return [];
    try {
      const sheets = sheetsClient();
      const response = await withRetry(() => sheets.spreadsheets.get({
        spreadsheetId,
        fields: "sheets.properties(sheetId,title)",
      }));
      return (response.data.sheets ?? []).flatMap((sheet) => {
        const title = sheet.properties?.title;
        const sheetId = sheet.properties?.sheetId;
        if (!title || sheetId == null) return [];
        return [{
          title,
          label: sheetDisplayName(title),
          url: `${spreadsheetUrl(spreadsheetId)}/edit#gid=${sheetId}`,
        }];
      });
    } catch (error) {
      statusErrors.push(error instanceof Error ? error.message : "Workbook tabs could not be listed.");
      return [];
    }
  };
  const [masterSheets, visitorSheets] = await Promise.all([
    workbookSheets(masterSpreadsheetId),
    visitorSpreadsheetId && visitorSpreadsheetId !== masterSpreadsheetId
      ? workbookSheets(visitorSpreadsheetId)
      : Promise.resolve([]),
  ]);
  const missingMasterTabs = masterSpreadsheetId && masterSheets.length
    ? workbookStructureTabs("master").map((tab) => tab.title).filter((title) => !masterSheets.some((sheet) => sheet.title === title))
    : [];
  const missingVisitorTabs = visitorSpreadsheetId && visitorSpreadsheetId !== masterSpreadsheetId && visitorSheets.length
    ? workbookStructureTabs("visitor").map((tab) => tab.title).filter((title) => !visitorSheets.some((sheet) => sheet.title === title))
    : [];
  if (missingMasterTabs.length) {
    statusErrors.push(`The master workbook is missing ${missingMasterTabs.length} expected tabs. Run Full reconciliation, or open Extensions → Apps Script and run setupMasjidConnectWorkbook(). Missing: ${missingMasterTabs.join(", ")}.`);
  }
  if (missingVisitorTabs.length) {
    statusErrors.push(`The visitor workbook is missing ${missingVisitorTabs.length} expected tabs. Run Full reconciliation, or run setupMasjidConnectWorkbook() in the visitor workbook. Missing: ${missingVisitorTabs.join(", ")}.`);
  }
  return {
    credentialsConfigured: isSheetsCredentialConfigured() && !credentialError,
    credentialError,
    serviceAccountEmail: sheetsServiceAccountEmail(),
    masterSpreadsheetId,
    masterWorkbookUrl: masterSpreadsheetId ? spreadsheetUrl(masterSpreadsheetId) : null,
    visitorSpreadsheetId,
    visitorWorkbookUrl: visitorSpreadsheetId ? spreadsheetUrl(visitorSpreadsheetId) : null,
    masterSheets,
    visitorSheets,
    missingMasterTabs,
    missingVisitorTabs,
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
      `No destination workbook is configured. Create a Google Sheet, share it with ${email ?? "the service-account email"} as Editor, and set GOOGLE_SHEETS_MASTER_SPREADSHEET_URL to its full URL in Vercel. Alternatively, bootstrap per-master IDs in integration_settings/google_sheets.`,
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
    // Create the complete workbook shape before writing any dataset. This
    // makes Full reconciliation repair the "only two visitor tabs" state in
    // one pass, even if an individual dataset later reports an error.
    if (masterSpreadsheetId) {
      await ensureWorkbookStructure(masterSpreadsheetId, "master");
    }
    if (visitorWorkbookId && visitorWorkbookId !== masterSpreadsheetId) {
      await ensureWorkbookStructure(visitorWorkbookId, "visitor");
    }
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
            "Direct visitor entries · stored in Google Sheets, not Firestore",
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

const VERIFICATION_HEADERS = [
  "id",
  "fullName",
  "email",
  "emailVerified",
  "authProvider",
  "mobilePrivate",
  "mosqueName",
  "mosqueAddress",
  "locality",
  "city",
  "state",
  "applicantRole",
  "position",
  "imamName",
  "mutawalliName",
  "maktabAvailable",
  "maktabDetails",
  "janazahAvailable",
  "charpaiAvailable",
  "charpaiCount",
  "facilities",
  "mosqueOfficialPhone",
  "googleMapsUrl",
  "latitude",
  "longitude",
  "status",
  "reviewedBy",
  "reviewedAt",
  "mosqueId",
  "lastMessage",
  "lastMessageAt",
  "createdAt",
  "updatedAt",
  "submitterEmailLink",
  "mapLink",
  "publicContactName",
  "publicContactPhone",
] as const;

const MANAGER_USER_HEADERS = [
  "id",
  "displayName",
  "email",
  "emailVerified",
  "authProvider",
  "mobilePrivate",
  "role",
  "status",
  "mosqueId",
  "approvedAt",
  "nextVerificationAt",
  "updatedAt",
  "emailLink",
] as const;

function verificationSheetRow(id: string, data: FirebaseFirestore.DocumentData): SheetCell[] {
  const email = typeof data.email === "string" ? data.email : "";
  const mapsUrl = typeof data.googleMapsUrl === "string" ? data.googleMapsUrl : "";
  const latitude = typeof data.latitude === "number" ? data.latitude : null;
  const longitude = typeof data.longitude === "number" ? data.longitude : null;
  const values: Record<string, unknown> = { ...data, id };
  return VERIFICATION_HEADERS.map((key) => {
    if (key === "submitterEmailLink") {
      return email ? hyperlinkCell(`mailto:${encodeURIComponent(email)}`, "Email submitter") : "Not recorded";
    }
    if (key === "mapLink") {
      if (mapsUrl) return hyperlinkCell(mapsUrl, "Open mosque location");
      if (latitude != null && longitude != null) {
        return hyperlinkCell(
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`,
          "Open mosque location",
        );
      }
      return "Not recorded";
    }
    return cell(values[key]);
  });
}

function managerUserSheetRow(id: string, data: FirebaseFirestore.DocumentData): SheetCell[] {
  const email = typeof data.email === "string" ? data.email : "";
  const values: Record<string, unknown> = { ...data, id };
  return MANAGER_USER_HEADERS.map((key) => {
    if (key === "emailLink") {
      return email ? hyperlinkCell(`mailto:${encodeURIComponent(email)}`, "Email manager") : "Not recorded";
    }
    return cell(values[key]);
  });
}

/**
 * Best-effort structure preparation for automatic, per-entry writes. A
 * structure/formatting problem must not block the underlying record, but it is
 * logged so the explicit Full reconciliation action can repair it.
 */
async function prepareWorkbookStructureForDirectWrite(spreadsheetId: string) {
  try {
    if (spreadsheetId === configuredMasterSpreadsheetId()) {
      await ensureWorkbookStructure(spreadsheetId, "master");
    } else if (spreadsheetId === configuredVisitorSpreadsheetId()) {
      await ensureWorkbookStructure(spreadsheetId, "visitor");
    }
  } catch (error) {
    console.error("Workbook structure setup failed", error instanceof Error ? error.message : "unknown error");
  }
}

/**
 * Creates or updates one row without clearing the rest of a worksheet. This is
 * used for automatic, per-entry Google Sheets persistence.
 */
async function upsertDirectRow(
  spreadsheetId: string,
  tab: string,
  headers: readonly string[],
  id: string,
  row: SheetCell[],
): Promise<number> {
  const sheets = sheetsClient();
  await prepareWorkbookStructureForDirectWrite(spreadsheetId);
  const displayHeaders = headers.map(humanizeHeader);
  const sheetId = await ensureTab(sheets, spreadsheetId, tab, displayHeaders, 100);
  const existing = await withRetry(() => sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${quoteTab(tab)}!A2:A`,
    majorDimension: "COLUMNS",
  }));
  const ids = existing.data.values?.[0] ?? [];
  const index = ids.findIndex((value) => String(value) === id);
  let rowNumber: number;
  if (index >= 0) {
    rowNumber = index + 2;
    await withRetry(() => sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${quoteTab(tab)}!A${rowNumber}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [row.map(spreadsheetCell)] },
    }));
  } else {
    const response = await withRetry(() => sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${quoteTab(tab)}!A:A`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row.map(spreadsheetCell)] },
    }));
    const match = (response.data.updates?.updatedRange ?? "").match(/!A(\d+)/);
    rowNumber = match ? Number(match[1]) : ids.length + 2;
  }
  if (sheetId != null) {
    try {
      await formatTable(sheets, spreadsheetId, sheetId, displayHeaders, Math.max(rowNumber - 1, 1));
    } catch (error) {
      console.error(`Unable to format ${tab}`, error instanceof Error ? error.message : "unknown error");
    }
  }
  return rowNumber;
}

/** Automatically mirrors a manager verification submission/decision. */
export async function syncZimmedarRequestDirect(requestId: string): Promise<boolean> {
  if (!isSheetsCredentialConfigured() || sheetsCredentialError()) return false;
  try {
    const db = getFirebaseAdminDb();
    if (!db) return false;
    const snap = await db.collection("zimmedar_requests").doc(requestId).get();
    if (!snap.exists) return false;
    const target = directMasterTarget("VERIFICATION");
    const row = verificationSheetRow(requestId, snap.data() ?? {});
    await upsertDirectRow(target.spreadsheetId, target.tab, VERIFICATION_HEADERS, requestId, row);
    return true;
  } catch (error) {
    console.error("Automatic manager-request Sheet sync failed", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}

/** Automatically mirrors a manager account/pre-approval profile. */
export async function syncZimmedarAccountDirect(uid: string): Promise<boolean> {
  if (!isSheetsCredentialConfigured() || sheetsCredentialError()) return false;
  try {
    const db = getFirebaseAdminDb();
    if (!db) return false;
    const snap = await db.collection("users").doc(uid).get();
    if (!snap.exists) return false;
    const target = directMasterTarget(masterTabTitle("ZIMMEDAR_USERS"));
    const row = managerUserSheetRow(uid, snap.data() ?? {});
    await upsertDirectRow(target.spreadsheetId, target.tab, MANAGER_USER_HEADERS, uid, row);
    return true;
  } catch (error) {
    console.error("Automatic manager-account Sheet sync failed", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}

const ADMIN_SETTINGS_HEADERS = [
  "id",
  "reminderDays",
  "warningDays",
  "inactiveDays",
  "calculationMethod",
  "asrMethod",
  "autoMaghrib",
  "autoMaghribJamaat",
  "maghribAdjustmentMinutes",
  "adsWeb",
  "testAds",
  "reliabilityWeights",
  "updatedAt",
  "updatedBy",
] as const;

const TEAM_ACCESS_HEADERS = [
  "id",
  "displayName",
  "email",
  "role",
  "permissions",
  "status",
  "invitedBy",
  "createdAt",
  "updatedAt",
  "lastLoginAt",
] as const;

function teamAccessRow(id: string, data: FirebaseFirestore.DocumentData): SheetCell[] {
  const values: Record<string, unknown> = { ...data, id };
  return TEAM_ACCESS_HEADERS.map((key) => cell(values[key]));
}

/** Mirrors a delegated admin invitation, permission or status change. */
export async function syncAdminTeamMemberDirect(id: string): Promise<boolean> {
  if (!isSheetsCredentialConfigured() || sheetsCredentialError()) return false;
  try {
    const db = getFirebaseAdminDb();
    if (!db) return false;
    const snap = await db.collection("admin_team_members").doc(id).get();
    if (!snap.exists) return false;
    const target = directMasterTarget("TEAM_ACCESS");
    await upsertDirectRow(
      target.spreadsheetId,
      target.tab,
      TEAM_ACCESS_HEADERS,
      id,
      teamAccessRow(id, snap.data() ?? {}),
    );
    return true;
  } catch (error) {
    console.error("Automatic team-access Sheet sync failed", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}

export async function deleteAdminTeamMemberDirect(id: string): Promise<boolean> {
  try {
    return await deleteDirectRow("TEAM_ACCESS", id);
  } catch (error) {
    console.error("Automatic team-access Sheet deletion failed", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}

const AD_SETTINGS_HEADERS = [
  "id",
  "webEnabled",
  "testMode",
  "updatedAt",
  "updatedBy",
] as const;

/** Mirrors advertising controls whenever the Super Admin saves them. */
export async function writeAdSettingsDirect(input: {
  webEnabled: boolean;
  testMode: boolean;
  updatedBy?: string | null;
}) {
  const target = directMasterTarget("AD_SETTINGS");
  const values = {
    id: "ads",
    webEnabled: input.webEnabled,
    testMode: input.testMode,
    updatedAt: new Date().toISOString(),
    updatedBy: input.updatedBy ?? "",
  };
  const row = AD_SETTINGS_HEADERS.map((key) => cell(values[key]));
  const rowNumber = await upsertDirectRow(
    target.spreadsheetId,
    target.tab,
    AD_SETTINGS_HEADERS,
    "ads",
    row,
  );
  return { spreadsheetId: target.spreadsheetId, tab: target.tab, row: rowNumber };
}

/** Mirrors global platform controls whenever an administrator saves them. */
export async function writeAdminSettingsDirect(
  settings: Record<string, unknown>,
  updatedBy?: string | null,
) {
  const target = directMasterTarget("PLATFORM_SETTINGS");
  const values: Record<string, unknown> = {
    ...settings,
    id: "global",
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy ?? "",
  };
  const row = ADMIN_SETTINGS_HEADERS.map((key) => cell(values[key]));
  const rowNumber = await upsertDirectRow(
    target.spreadsheetId,
    target.tab,
    ADMIN_SETTINGS_HEADERS,
    "global",
    row,
  );
  return { spreadsheetId: target.spreadsheetId, tab: target.tab, row: rowNumber };
}

/** Removes a deleted mosque from the operational master directory. */
export async function deleteMosqueFromDirectoryDirect(mosqueId: string): Promise<boolean> {
  try {
    return await deleteDirectRow("MASTER_MASJID", mosqueId);
  } catch (error) {
    console.error("Automatic mosque-directory Sheet deletion failed", error instanceof Error ? error.message : "unknown error");
    return false;
  }
}

const GLOBAL_EVENT_HEADERS = [
  "id",
  "title",
  "description",
  "date",
  "startTime",
  "endTime",
  "venue",
  "city",
  "status",
  "createdBy",
  "createdAt",
  "updatedAt",
] as const;

export interface DirectGlobalEventInput {
  id: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime?: string | null;
  venue: string;
  city: string;
  status: "published" | "draft" | "archived";
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

function globalEventRow(input: DirectGlobalEventInput): SheetCell[] {
  const now = formatSheetTimestamp(new Date());
  return [
    input.id,
    input.title,
    input.description,
    input.date,
    input.startTime,
    input.endTime ?? "",
    input.venue,
    input.city,
    input.status,
    input.createdBy ?? "",
    cell(input.createdAt ?? now),
    cell(input.updatedAt ?? now),
  ];
}

export type SheetCityEvent = GlobalEvent & {
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
};

function globalEventFromRow(row: unknown[]): SheetCityEvent | null {
  const value = (key: typeof GLOBAL_EVENT_HEADERS[number]) => String(row[GLOBAL_EVENT_HEADERS.indexOf(key)] ?? "").trim();
  const id = value("id");
  const title = value("title");
  const date = value("date");
  const startTime = value("startTime");
  const venue = value("venue");
  if (!id || !title || !date || !startTime || !venue) return null;
  const status = value("status");
  return {
    id,
    title,
    description: value("description"),
    date,
    startTime,
    ...(value("endTime") ? { endTime: value("endTime") } : {}),
    venue,
    city: value("city") || CITY.name,
    status: status === "draft" || status === "archived" ? status : "published",
    ...(value("createdBy") ? { createdBy: value("createdBy") } : {}),
    ...(value("createdAt") ? { createdAt: parseSheetTimestamp(value("createdAt")) } : {}),
    ...(value("updatedAt") ? { updatedAt: parseSheetTimestamp(value("updatedAt")) } : {}),
  };
}

/**
 * Reads city-wide programmes from the operational workbook. Super Admin
 * publishing writes here immediately, so the public home page and events
 * calendar can show the same source of truth as the private reporting tabs.
 */
export async function readCityEventsFromSheets(options: { includeAll?: boolean; strict?: boolean } = {}): Promise<SheetCityEvent[]> {
  try {
    const target = directMasterTarget("CITY_EVENTS");
    const sheets = sheetsClient();
    const response = await withRetry(() => sheets.spreadsheets.values.get({
      spreadsheetId: target.spreadsheetId,
      range: `${quoteTab(target.tab)}!A2:L`,
      majorDimension: "ROWS",
    }));
    return (response.data.values ?? [])
      .map((row) => globalEventFromRow(row))
      .filter((item): item is SheetCityEvent => Boolean(item))
      .filter((item) => options.includeAll || item.status === "published")
      .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  } catch (error) {
    console.error("Unable to read city events from Google Sheets", error instanceof Error ? error.message : "unknown error");
    if (options.strict) throw error;
    return [];
  }
}

/** Saves a city-wide event to Google Sheets at the moment it is published. */
export async function writeGlobalEventDirect(input: DirectGlobalEventInput) {
  const target = directMasterTarget("CITY_EVENTS");
  const rowNumber = await upsertDirectRow(
    target.spreadsheetId,
    target.tab,
    GLOBAL_EVENT_HEADERS,
    input.id,
    globalEventRow(input),
  );
  return { spreadsheetId: target.spreadsheetId, tab: target.tab, row: rowNumber };
}

export async function deleteGlobalEventDirect(id: string): Promise<boolean> {
  return deleteDirectRow("CITY_EVENTS", id);
}

const NOTIFICATION_HEADERS = [
  "id",
  "title",
  "body",
  "audience",
  "targetId",
  "topic",
  "priority",
  "status",
  "messageId",
  "error",
  "createdBy",
  "createdAt",
  "updatedAt",
] as const;

export interface DirectNotificationInput {
  id: string;
  title: string;
  body: string;
  audience: string;
  targetId: string;
  topic: string;
  priority: string;
  status: string;
  messageId?: string | null;
  error?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** Mirrors admin-composed notification records at send time. */
export async function writeNotificationDirect(input: DirectNotificationInput) {
  const target = directMasterTarget("NOTIFICATIONS");
  const now = new Date().toISOString();
  const row = NOTIFICATION_HEADERS.map((key) => {
    if (key === "createdAt") return input.createdAt ?? now;
    if (key === "updatedAt") return input.updatedAt ?? now;
    return cell(input[key] ?? "");
  });
  const rowNumber = await upsertDirectRow(
    target.spreadsheetId,
    target.tab,
    NOTIFICATION_HEADERS,
    input.id,
    row,
  );
  return { spreadsheetId: target.spreadsheetId, tab: target.tab, row: rowNumber };
}
