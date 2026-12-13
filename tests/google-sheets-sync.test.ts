// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import { configuredMasterSpreadsheetId, configuredVisitorSpreadsheetId, getSheetsStatus, SheetsSyncError, spreadsheetCell, spreadsheetUrl, syncGoogleSheets, visitorSheetRow } from "@/lib/google-sheets";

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
