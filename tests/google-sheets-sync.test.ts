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

import { configuredMasterSpreadsheetId, configuredVisitorSpreadsheetId, getSheetsStatus, SheetsSyncError, spreadsheetUrl, syncGoogleSheets } from "@/lib/google-sheets";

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
