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

import { SheetsSyncError, syncGoogleSheets } from "@/lib/google-sheets";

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
});
