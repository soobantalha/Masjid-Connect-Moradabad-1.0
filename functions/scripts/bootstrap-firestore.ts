/**
 * Initializes only the real configuration documents required by Masjid Connect.
 * It does not create sample mosques, visitors, analytics, notifications or revenue.
 *
 * Required environment variables:
 *   GOOGLE_APPLICATION_CREDENTIALS=/secure/path/service-account.json
 *   FIREBASE_PROJECT_ID=your-project-id
 *   CONFIRM_PROJECT_ID=your-project-id       (must match exactly)
 *
 * Optional:
 *   SHEETS_REGISTRY_JSON=/absolute/path/sheets-registry.json
 *
 * Run from the repository root:
 *   npm --prefix functions run bootstrap-firestore
 */
import { readFileSync } from "node:fs";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const MASTER_NAMES = [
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

function requireEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function loadSheetsRegistry() {
  const path = process.env.SHEETS_REGISTRY_JSON?.trim();
  if (!path) return null;
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  const entries: [string, unknown][] = Array.isArray(parsed)
    ? parsed.map((row) => [row.name, row.spreadsheetId])
    : parsed && typeof parsed === "object"
      ? Object.entries(parsed)
      : [];
  const registry: Record<string, string> = {};
  for (const [name, id] of entries) {
    if (!(MASTER_NAMES as readonly string[]).includes(name)) continue;
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{20,}$/.test(id)) {
      if (id) throw new Error(`Invalid spreadsheet ID supplied for ${name}.`);
      continue;
    }
    registry[name] = id;
  }
  return registry;
}

async function main() {
  const projectId = requireEnv("FIREBASE_PROJECT_ID");
  const confirmation = requireEnv("CONFIRM_PROJECT_ID");
  if (confirmation !== projectId) {
    throw new Error(`CONFIRM_PROJECT_ID must exactly match FIREBASE_PROJECT_ID (${projectId}). No changes were made.`);
  }
  requireEnv("GOOGLE_APPLICATION_CREDENTIALS");

  initializeApp({ credential: applicationDefault(), projectId });
  const db = getFirestore();
  const now = FieldValue.serverTimestamp();

  const globalSettings = {
    city: "Moradabad",
    state: "Uttar Pradesh",
    country: "India",
    timezone: "Asia/Kolkata",
    latitude: 28.84,
    longitude: 78.78,
    reminderDays: 3,
    warningDays: 7,
    inactiveDays: 15,
    reliabilityWeights: { verification: 25, freshness: 30, activity: 15, completeness: 20, events: 10 },
    calculationMethod: "Karachi (Fajr 18°, Isha 18°)",
    asrMethod: "Hanafi",
    adsWeb: false,
    testAds: true,
    updatedAt: now,
    updatedBy: "bootstrap-script",
  };

  await db.collection("admin_settings").doc("global").set(globalSettings, { merge: true });
  await db.collection("admin_settings").doc("public").set({
    city: "Moradabad",
    ads: { webEnabled: false, testMode: true },
    updatedAt: now,
  }, { merge: true });
  await db.collection("admin_settings").doc("ads").set({
    webEnabled: false,
    testMode: true,
    updatedAt: now,
    updatedBy: "bootstrap-script",
  }, { merge: true });
  await db.collection("integration_settings").doc("sync_lock").set({
    status: "idle",
    updatedAt: now,
  }, { merge: true });

  const sheetsRegistry = loadSheetsRegistry();
  if (sheetsRegistry) {
    await db.collection("integration_settings").doc("google_sheets").set({
      ...sheetsRegistry,
      updatedAt: now,
    }, { merge: true });
  }

  console.log(`Initialized real configuration in Firebase project: ${projectId}`);
  console.log("Created/updated: admin_settings/global, admin_settings/public, admin_settings/ads, integration_settings/sync_lock");
  console.log(sheetsRegistry
    ? `Registered ${Object.keys(sheetsRegistry).length} existing Google Sheets workbooks.`
    : "No Sheets registry supplied. Cloud Functions can create workbooks during the first Super Admin sync.");
  console.log("No sample mosques, analytics, visitors, notifications or advertising revenue were created.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
