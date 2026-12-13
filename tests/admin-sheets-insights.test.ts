// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSuperAdminAccess: vi.fn(),
  configuredMasterSpreadsheetId: vi.fn(),
  isSheetsCredentialConfigured: vi.fn(),
  readVisitorProfilesFromSheets: vi.fn(),
  readManagerUsersFromSheets: vi.fn(),
  readMosquesFromSheets: vi.fn(),
}));

vi.mock("@/lib/privileged-auth", () => ({
  AccessError: class AccessError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  },
  requireSuperAdminAccess: mocks.requireSuperAdminAccess,
}));
vi.mock("@/lib/google-sheets", () => ({
  configuredMasterSpreadsheetId: mocks.configuredMasterSpreadsheetId,
  isSheetsCredentialConfigured: mocks.isSheetsCredentialConfigured,
  readVisitorProfilesFromSheets: mocks.readVisitorProfilesFromSheets,
  readManagerUsersFromSheets: mocks.readManagerUsersFromSheets,
  readMosquesFromSheets: mocks.readMosquesFromSheets,
  SheetsSyncError: class SheetsSyncError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  },
}));

import { GET } from "@/app/api/admin/sheets/insights/route";

describe("direct Google Sheets admin insights", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireSuperAdminAccess.mockResolvedValue({ uid: "admin", isSuperAdmin: true });
    mocks.isSheetsCredentialConfigured.mockReturnValue(true);
    mocks.configuredMasterSpreadsheetId.mockReturnValue("1Workbook1234567890");
    mocks.readVisitorProfilesFromSheets.mockResolvedValue([{
      id: "visitor-1",
      name: "Ahmed Khan",
      preferredMosqueName: "Jama Masjid",
      visitCount: 4,
      mostOpenedTab: "Home",
    }]);
    mocks.readManagerUsersFromSheets.mockResolvedValue([{
      id: "manager-1",
      displayName: "Test Manager",
      email: "manager@example.com",
      emailVerified: true,
      role: "zimmedar",
      status: "active",
      mosqueId: "mcm-mbd-test",
    }]);
    mocks.readMosquesFromSheets.mockResolvedValue([{
      id: "mcm-mbd-test",
      name: "Jama Masjid",
      verified: true,
      active: true,
    }]);
  });

  it("requires Super Admin access and reads dashboard data only from Sheets", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      source: "google-sheets",
      visitorProfiles: [{ name: "Ahmed Khan", mostOpenedTab: "Home" }],
      managers: [{ displayName: "Test Manager", email: "manager@example.com" }],
      mosques: [{ id: "mcm-mbd-test", name: "Jama Masjid" }],
    });
    expect(mocks.requireSuperAdminAccess).toHaveBeenCalled();
    expect(mocks.readVisitorProfilesFromSheets).toHaveBeenCalledWith(5000, true);
    expect(mocks.readManagerUsersFromSheets).toHaveBeenCalledWith(5000, true);
    expect(mocks.readMosquesFromSheets).toHaveBeenCalledWith(5000, true);
  });

  it("fails closed when the new workbook URL is not configured", async () => {
    mocks.configuredMasterSpreadsheetId.mockReturnValue(null);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(mocks.readVisitorProfilesFromSheets).not.toHaveBeenCalled();
  });
});
