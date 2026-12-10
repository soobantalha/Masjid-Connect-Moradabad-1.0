// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const requestRef: any = { id: "request-1" };
  const transaction = {
    get: vi.fn(),
    set: vi.fn(),
  };
  const db = {
    collection: vi.fn<any>(() => ({ doc: vi.fn(() => requestRef) })),
    runTransaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  const auth = {
    verifySessionCookie: vi.fn(async () => ({ uid: "admin-uid" })),
    getUser: vi.fn(),
    setCustomUserClaims: vi.fn(async () => undefined),
    revokeRefreshTokens: vi.fn(async () => undefined),
  };
  return { auth, db, requestRef, transaction };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "valid-session" }) }),
}));
vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time" },
  Timestamp: { fromDate: (date: Date) => date.toISOString() },
}));
vi.mock("@/lib/firebase-admin", () => ({
  ADMIN_SESSION_COOKIE: "mcm_admin_session",
  getFirebaseAdminAuth: () => mocks.auth,
  getFirebaseAdminDb: () => mocks.db,
}));

import { POST } from "@/app/api/admin/zimmedar-actions/route";

const pendingRequest = {
  ownerUid: "owner-uid",
  email: "zimmedar@example.com",
  emailVerified: true,
  fullName: "Test Zimmedar",
  authProvider: "google.com",
  mobilePrivate: "+919999999999",
  mosqueName: "Test Masjid",
  mosqueAddress: "Test address, Moradabad",
  locality: "Katghar",
  city: "Moradabad",
  state: "Uttar Pradesh",
  mosqueOfficialPhone: null,
  status: "pending",
};

function post(body: unknown) {
  return new Request("https://mcm.example/api/admin/zimmedar-actions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://mcm.example",
      Host: "mcm.example",
    },
    body: JSON.stringify(body),
  });
}

describe("server-side Zimmedar administration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.verifySessionCookie.mockResolvedValue({ uid: "admin-uid" });
    mocks.auth.getUser.mockImplementation(async (uid: string) => uid === "admin-uid"
      ? { uid, disabled: false, emailVerified: true, customClaims: { role: "superAdmin" } }
      : { uid, disabled: false, emailVerified: true, email: "zimmedar@example.com" });
    mocks.requestRef.get = vi.fn(async () => ({ exists: true, data: () => pendingRequest }));
    mocks.db.collection.mockReturnValue({ doc: vi.fn(() => mocks.requestRef) });
    mocks.transaction.get.mockResolvedValue({ exists: true, data: () => pendingRequest });
  });

  it("approves a verified request and issues restricted mosque claims", async () => {
    const response = await POST(post({ action: "review", requestId: "request-1", decision: "approved", reason: "Committee confirmed" }));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toMatchObject({ success: true, status: "approved" });
    expect(result.mosqueId).toMatch(/^mcm-mbd-[a-f0-9]{10}$/);
    expect(mocks.auth.setCustomUserClaims).toHaveBeenCalledWith("owner-uid", { role: "zimmedar", mosqueId: result.mosqueId });
    expect(mocks.transaction.set).toHaveBeenCalled();
  });

  it("denies a caller without the Super Admin claim", async () => {
    mocks.auth.getUser.mockResolvedValue({ uid: "admin-uid", disabled: false, emailVerified: true, customClaims: { role: "zimmedar" } });
    const response = await POST(post({ action: "review", requestId: "request-1", decision: "approved" }));
    expect(response.status).toBe(403);
    expect(mocks.auth.setCustomUserClaims).not.toHaveBeenCalled();
  });

  it("suspends access by clearing claims and revoking sessions", async () => {
    mocks.db.collection.mockReturnValue({
      doc: vi.fn(() => ({
        get: vi.fn(async () => ({ exists: true, data: () => ({ status: "active", mosqueId: "mcm-mbd-test" }) })),
        set: vi.fn(async () => undefined),
      })),
      add: vi.fn(async () => undefined),
    });
    const response = await POST(post({ action: "setStatus", uid: "owner-uid", status: "suspended" }));
    expect(response.status).toBe(200);
    expect(mocks.auth.setCustomUserClaims).toHaveBeenCalledWith("owner-uid", {});
    expect(mocks.auth.revokeRefreshTokens).toHaveBeenCalledWith("owner-uid");
  });
});
