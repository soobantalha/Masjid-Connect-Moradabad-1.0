// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const append = vi.fn(async (..._args: unknown[]) => ({ data: { updates: { updatedRange: "'VISITOR_PROFILES'!A2:P2" } } }));
  const get = vi.fn(async (..._args: unknown[]) => ({ data: { values: [] } }));
  const update = vi.fn(async (..._args: unknown[]) => ({ data: {} }));
  const batchUpdate = vi.fn(async (..._args: unknown[]) => ({ data: { replies: [{ addSheet: { properties: { sheetId: 1 } } }] } }));
  const valuesBatchUpdate = vi.fn(async (..._args: unknown[]) => ({ data: {} }));
  const spreadsheetGet = vi.fn(async (..._args: unknown[]) => ({
    data: {
      sheets: [{
        properties: {
          sheetId: 1,
          title: "VISITOR_PROFILES",
          gridProperties: { rowCount: 1000, columnCount: 18 },
        },
      }],
    },
  }));
  return { append, get, update, batchUpdate, valuesBatchUpdate, spreadsheetGet };
});

vi.mock("server-only", () => ({}));
vi.mock("firebase-admin/firestore", () => ({ FieldValue: { serverTimestamp: () => "server-time" } }));
vi.mock("@/lib/firebase-admin", () => ({ getFirebaseAdminDb: () => null }));
vi.mock("googleapis/build/src/apis/sheets", () => ({
  auth: { GoogleAuth: class GoogleAuth {} },
  sheets: () => ({
    spreadsheets: {
      get: mocks.spreadsheetGet,
      batchUpdate: mocks.batchUpdate,
      values: { get: mocks.get, update: mocks.update, append: mocks.append, clear: vi.fn(), batchUpdate: mocks.valuesBatchUpdate },
    },
  }),
}));

import { spreadsheetCell, writeVisitorProfileDirect } from "@/lib/google-sheets";

describe("visitor profile Sheets request payload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_JSON", JSON.stringify({
      client_email: "sheets@example.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\ntest\\n-----END PRIVATE KEY-----\\n",
      project_id: "example-project",
    }));
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("GOOGLE_SHEETS_MASTER_SPREADSHEET_URL", "https://docs.google.com/spreadsheets/d/1Workbook1234567890/edit");
    vi.stubEnv("GOOGLE_SHEETS_VISITOR_SPREADSHEET_URL", "");
  });

  it("writes only scalar USER_ENTERED values and never a formula struct", async () => {
    await writeVisitorProfileDirect({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Ahmed Khan",
      preferredMosqueId: "mcm-mbd-test",
      preferredMosqueName: "Jama Masjid",
      locale: "en",
      source: "web-entry",
    });
    expect(mocks.append).toHaveBeenCalledTimes(1);
    const request = mocks.append.mock.calls[0][0] as unknown as {
      valueInputOption: string;
      requestBody: { values: unknown[][] };
    };
    expect(request.valueInputOption).toBe("USER_ENTERED");
    const row = request.requestBody.values[0];
    expect(row[1]).toBe("Ahmed Khan");
    expect(row[3]).toBe("Jama Masjid");
    expect(row[6]).toMatch(/IST$/);
    expect(row[7]).toMatch(/IST$/);
    expect(row[8]).toMatch(/^=HYPERLINK\("https?:\/\/[^"]+\/mosques\/mcm-mbd-test","Open preferred mosque"\)$/);
    for (const value of row) {
      expect(["string", "number", "boolean"]).toContain(typeof value);
      expect(value).not.toMatchObject({ formula: expect.anything() });
    }
  });

  it("never serializes an arbitrary formula object as a Sheets struct", () => {
    const result = spreadsheetCell({ formula: '=HYPERLINK("https://evil.example","Click")' });
    expect(typeof result).toBe("string");
    expect(JSON.parse(result as string)).toEqual({
      formula: '=HYPERLINK("https://evil.example","Click")',
    });
  });

  it("neutralises a visitor name that tries to become a hyperlink formula", async () => {
    await writeVisitorProfileDirect({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: '=HYPERLINK("https://evil.example","Click")',
      preferredMosqueId: "",
      locale: "en",
    });
    const request = mocks.append.mock.calls[0][0] as unknown as { requestBody: { values: unknown[][] } };
    expect(request.requestBody.values[0][1]).toBe("'=HYPERLINK(\"https://evil.example\",\"Click\")");
  });
});
