// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class SheetsSyncError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  }
  return {
    SheetsSyncError,
    writeVisitorProfileDirect: vi.fn(),
    deleteVisitorProfileFromSheets: vi.fn(),
  };
});

vi.mock("@/lib/google-sheets", () => mocks);

import { DELETE, POST } from "@/app/api/visitor-profile/route";

function post(body: unknown, method = "POST") {
  return new Request("https://mcm.example/api/visitor-profile", {
    method,
    headers: { "Content-Type": "application/json", Origin: "https://mcm.example", Host: "mcm.example" },
    body: JSON.stringify(body),
  });
}

describe("Sheets-only visitor profile route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.writeVisitorProfileDirect.mockResolvedValue({ spreadsheetId: "sheet-id", tab: "Private Visitor Profiles", row: 2 });
    mocks.deleteVisitorProfileFromSheets.mockResolvedValue(true);
  });

  it("writes the compulsory name and favourite mosque directly to the private sheet", async () => {
    const response = await POST(post({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Ahmed Khan",
      preferredMosqueId: "mcm-mbd-test",
      preferredMosqueName: "Jama Masjid",
      locale: "en",
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, saved: true });
    expect(mocks.writeVisitorProfileDirect).toHaveBeenCalledWith(expect.objectContaining({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Ahmed Khan",
      preferredMosqueId: "mcm-mbd-test",
      preferredMosqueName: "Jama Masjid",
      source: "web-entry",
    }));
    const written = mocks.writeVisitorProfileDirect.mock.calls[0][0];
    expect(written).not.toHaveProperty("email");
    expect(written).not.toHaveProperty("mobilePrivate");
  });

  it("requires a real visitor name", async () => {
    const response = await POST(post({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "A",
      locale: "en",
    }));
    expect(response.status).toBe(400);
    expect(mocks.writeVisitorProfileDirect).not.toHaveBeenCalled();
  });

  it("removes the visitor sheet row without any Firestore operation", async () => {
    const response = await DELETE(post({ id: "123e4567-e89b-12d3-a456-426614174000" }, "DELETE"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, saved: true, removed: true });
    expect(mocks.deleteVisitorProfileFromSheets).toHaveBeenCalledWith("123e4567-e89b-12d3-a456-426614174000");
  });

  it("surfaces a Sheets configuration failure instead of claiming success", async () => {
    mocks.writeVisitorProfileDirect.mockRejectedValue(new mocks.SheetsSyncError("Share the visitor sheet with the service account.", 503));
    const response = await POST(post({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Ahmed Khan",
      locale: "en",
    }));
    expect(response.status).toBe(503);
    const result = await response.json();
    expect(result).toMatchObject({ success: false, saved: false });
    expect(JSON.stringify(result)).not.toMatch(/Google|Sheets|spreadsheet|service account/i);
  });
});
