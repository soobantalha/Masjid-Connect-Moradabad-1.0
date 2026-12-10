// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const mosqueGet = vi.fn();
  const profileGet = vi.fn();
  const profileSet = vi.fn();
  const profileDelete = vi.fn();
  const queueSet = vi.fn();
  const queueDelete = vi.fn();
  const auditAdd = vi.fn();
  const db = {
    collection: vi.fn((name: string) => ({
      doc: vi.fn(() => ({
        get: name === "mosques" ? mosqueGet : profileGet,
        set: name === "visitor_profiles" ? profileSet : queueSet,
        delete: name === "visitor_profiles" ? profileDelete : queueDelete,
      })),
      add: auditAdd,
    })),
  };
  return {
    db,
    mosqueGet,
    profileGet,
    profileSet,
    profileDelete,
    queueSet,
    queueDelete,
    auditAdd,
    sheetsSync: vi.fn(),
  };
});

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time" },
}));
vi.mock("@/lib/firebase-admin", () => ({
  getFirebaseAdminDb: () => mocks.db,
}));
vi.mock("@/lib/google-sheets", () => ({
  syncVisitorProfilesToSheets: mocks.sheetsSync,
}));

import { DELETE, POST } from "@/app/api/visitor-profile/route";

function post(body: unknown) {
  return new Request("https://mcm.example/api/visitor-profile", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://mcm.example", Host: "mcm.example" },
    body: JSON.stringify(body),
  });
}

describe("consented visitor profile sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mosqueGet.mockResolvedValue({
      exists: true,
      data: () => ({ name: "Jama Masjid", active: true, verified: true }),
    });
    mocks.profileGet.mockResolvedValue({ exists: false, data: () => undefined });
    mocks.profileSet.mockResolvedValue(undefined);
    mocks.profileDelete.mockResolvedValue(undefined);
    mocks.queueSet.mockResolvedValue(undefined);
    mocks.queueDelete.mockResolvedValue(undefined);
    mocks.auditAdd.mockResolvedValue(undefined);
    mocks.sheetsSync.mockResolvedValue(true);
  });

  it("stores only the consented name and mosque preference, then syncs", async () => {
    const response = await POST(post({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Ahmed Khan",
      preferredMosqueId: "mcm-mbd-test",
      locale: "en",
      consentToSheets: true,
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, sheetsSynced: true });
    const profile = mocks.profileSet.mock.calls[0][0];
    expect(profile).toMatchObject({
      name: "Ahmed Khan",
      preferredMosqueId: "mcm-mbd-test",
      preferredMosqueName: "Jama Masjid",
      consentToSheets: true,
    });
    expect(profile).not.toHaveProperty("email");
    expect(profile).not.toHaveProperty("mobilePrivate");
    expect(mocks.sheetsSync).toHaveBeenCalled();
  });

  it("does not accept a preference for an unverified mosque", async () => {
    mocks.mosqueGet.mockResolvedValue({
      exists: true,
      data: () => ({ name: "Pending Masjid", active: true, verified: false }),
    });
    const response = await POST(post({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Ahmed Khan",
      preferredMosqueId: "mcm-mbd-pending",
      locale: "en",
      consentToSheets: true,
    }));
    expect(response.status).toBe(400);
    expect(mocks.profileSet).not.toHaveBeenCalled();
  });

  it("requires explicit Sheets consent", async () => {
    const response = await POST(post({
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Ahmed Khan",
      locale: "en",
      consentToSheets: false,
    }));
    expect(response.status).toBe(400);
    expect(mocks.profileSet).not.toHaveBeenCalled();
  });

  it("can remove the optional server copy and refresh the sheet", async () => {
    mocks.profileGet.mockResolvedValue({ exists: true, data: () => ({ name: "Ahmed Khan" }) });
    const response = await DELETE(post({ id: "123e4567-e89b-12d3-a456-426614174000" }));
    expect(response.status).toBe(200);
    expect(mocks.profileDelete).toHaveBeenCalled();
    expect(mocks.queueDelete).toHaveBeenCalled();
    expect(mocks.sheetsSync).toHaveBeenCalled();
  });
});