// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const mocks = vi.hoisted(() => {
  const registryRef = { get: vi.fn() };
  const db = {
    collection: vi.fn(() => ({ doc: vi.fn(() => registryRef) })),
  };
  return { db, registryRef };
});

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time" },
}));
vi.mock("@/lib/firebase-admin", () => ({
  getFirebaseAdminDb: () => mocks.db,
}));

import { configuredMasterSpreadsheetId, configuredVisitorSpreadsheetId, formatSheetTimestamp, getSheetsStatus, parseSheetTimestamp, SheetsSyncError, spreadsheetCell, spreadsheetUrl, syncGoogleSheets, visitorSheetRow } from "@/lib/google-sheets";

describe("Google Sheets synchronization configuration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.registryRef.get.mockResolvedValue({ data: () => undefined });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("fails honestly when no server credential is configured", async () => {
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("GOOGLE_APPLICATION_CREDENTIALS", "");
    vi.stubEnv("K_SERVICE", "");
    await expect(syncGoogleSheets("admin")).rejects.toMatchObject({ status: 503 });
  });

  it("explains how to configure a destination workbook", async () => {
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", JSON.stringify({
      client_email: "sheets@example.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\ntest\\n-----END PRIVATE KEY-----\\n",
      project_id: "example-project",
    }));
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("GOOGLE_SHEETS_MASTER_SPREADSHEET_ID", "");
    await expect(syncGoogleSheets("admin")).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("sheets@example.iam.gserviceaccount.com"),
    });
  });

  it("accepts a real spreadsheet URL", () => {
    vi.stubEnv("GOOGLE_SHEETS_MASTER_SPREADSHEET_ID", "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890/edit");
    expect(configuredMasterSpreadsheetId()).toBe("1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890");
  });

  it("supports a separate private visitor user workbook", () => {
    vi.stubEnv("GOOGLE_SHEETS_VISITOR_SPREADSHEET_ID", "https://docs.google.com/spreadsheets/d/1VisitorWorkbook1234567890/edit");
    expect(configuredVisitorSpreadsheetId()).toBe("1VisitorWorkbook1234567890");
    expect(spreadsheetUrl("1VisitorWorkbook1234567890")).toContain("docs.google.com/spreadsheets/d/1VisitorWorkbook1234567890");
  });

  it("writes timestamps in IST and reads them back as the same instant", () => {
    const instant = "2026-12-13T06:37:21.422Z";
    expect(formatSheetTimestamp(instant)).toBe("2026-12-13 12:07:21 PM IST");
    expect(parseSheetTimestamp("2026-12-13 12:07:21 PM IST")).toBe("2026-12-13T06:37:21.000Z");
    const row = visitorSheetRow({ id: "123e4567-e89b-12d3-a456-426614174000", name: "Ahmed Khan", preferredMosqueId: "mcm-mbd-test", createdAt: instant, updatedAt: instant });
    expect(row[6]).toBe("2026-12-13 12:07:21 PM IST");
    expect(row[7]).toBe("2026-12-13 12:07:21 PM IST");
  });

  it("ships an Apps Script setup that creates every canonical and presentation tab in IST", () => {
    const source = readFileSync("google-apps-script/Code.gs", "utf8");
    expect(source).toContain("setSpreadsheetTimeZone('Asia/Kolkata')");
    for (const tab of [
      "VISITOR_PROFILES", "VISITOR_ACTIVITY", "MASTER_MASJID", "MANAGER_USERS",
      "VERIFICATION", "MANAGER_ACTIVITY", "ANNOUNCEMENTS", "MANAGER_EVENTS",
      "CITY_EVENTS", "EVENTS", "NOTIFICATIONS", "PRAYER_LOGS", "AUDIT_LOGS",
      "TEAM_ACCESS", "PLATFORM_SETTINGS", "AD_SETTINGS", "VISITORS",
      "MOSQUE_ANALYTICS", "MONTHLY_REPORTS", "AD_REVENUE_REPORTS",
      "Visitors & Users", "Masjids", "Manager Directory", "DASHBOARD",
    ]) {
      expect(source).toContain(tab);
    }
    expect(source).toContain("function setupMasjidConnectWorkbook()");
  });

  it("sends hyperlink formulas as plain USER_ENTERED strings, never formula structs", () => {
    const row = visitorSheetRow({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Ahmed Khan",
      preferredMosqueId: "mcm-mbd-test",
      preferredMosqueName: "Jama Masjid",
      locale: "en",
    }).map(spreadsheetCell);
    expect(row[1]).toBe("Ahmed Khan");
    expect(row[8]).toMatch(/^=HYPERLINK\("https?:\/\/[^\"]+\/mosques\/mcm-mbd-test","Open preferred mosque"\)$/);
    for (const value of row) {
      expect(["string", "number", "boolean"]).toContain(typeof value);
      expect(value).not.toMatchObject({ formula: expect.anything() });
    }
  });

  it("neutralises formula-like visitor text while preserving only internally created hyperlinks", () => {
    expect(spreadsheetCell("=IMPORTXML(\"https://evil.example\")")).toBe("'=IMPORTXML(\"https://evil.example\")");
    expect(spreadsheetCell('=HYPERLINK("https://evil.example","Click")')).toBe("'=HYPERLINK(\"https://evil.example\",\"Click\")");
    const trusted = visitorSheetRow({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "=HYPERLINK(\"https://evil.example\",\"Click\")",
      preferredMosqueId: "mcm-mbd-test",
      preferredMosqueName: "Jama Masjid",
      locale: "en",
    }).map(spreadsheetCell);
    expect(trusted[1]).toBe("'=HYPERLINK(\"https://evil.example\",\"Click\")");
    expect(trusted[8]).toMatch(/^=HYPERLINK\("https?:\/\/[^"]+\/mosques\/mcm-mbd-test","Open preferred mosque"\)$/);
  });

  it("rejects an Apps Script web-app URL instead of treating it as a workbook", async () => {
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", JSON.stringify({
      client_email: "sheets@example.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\ntest\\n-----END PRIVATE KEY-----\\n",
      project_id: "example-project",
    }));
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("GOOGLE_SHEETS_MASTER_SPREADSHEET_ID", "https://script.google.com/macros/s/example/exec");
    await expect(syncGoogleSheets("admin")).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("Apps Script web-app URL"),
    });
    const status = await getSheetsStatus();
    expect(status.destinationConfigured).toBe(false);
    expect(status.destinationError).toContain("Apps Script web-app URL");
  });
});
