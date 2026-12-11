// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const requestRef: any = { id: "request-1", get: vi.fn(), collection: vi.fn(() => ({ doc: vi.fn(() => ({})) })) };
  const profileRef: any = { get: vi.fn(), set: vi.fn() };
  const transaction = {
    get: vi.fn(),
    set: vi.fn(),
  };
  const batch = {
    set: vi.fn(),
    commit: vi.fn(async () => undefined),
  };
  const db = {
    collection: vi.fn<any>((name: string) => ({ doc: vi.fn(() => name === "users" ? profileRef : requestRef) })),
    runTransaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) => callback(transaction)),
    batch: vi.fn(() => batch),
  };
  const auth = {
    verifySessionCookie: vi.fn(async () => ({ uid: "admin-uid" })),
    getUser: vi.fn(),
    setCustomUserClaims: vi.fn(async () => undefined),
    revokeRefreshTokens: vi.fn(async () => undefined),
  };
  return { auth, db, requestRef, profileRef, transaction, batch };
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
const sheets = vi.hoisted(() => ({
  syncMosqueDirect: vi.fn(async () => true),
  syncZimmedarRequestDirect: vi.fn(async () => true),
  syncZimmedarAccountDirect: vi.fn(async () => true),
}));
vi.mock("@/lib/google-sheets", () => sheets);

import { POST } from "@/app/api/admin/zimmedar-actions/route";

const pendingRequest = {
  ownerUid: "request-1",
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
    mocks.profileRef.get.mockResolvedValue({ exists: true, data: () => ({ status: "pending", role: "zimmedar" }) });
    mocks.db.collection.mockImplementation(((name: string) => ({ doc: vi.fn(() => name === "users" ? mocks.profileRef : mocks.requestRef) })) as any);
    mocks.transaction.get.mockResolvedValue({ exists: true, data: () => pendingRequest });
  });

  it("approves a verified request and issues restricted mosque claims", async () => {
    const response = await POST(post({ action: "review", requestId: "request-1", decision: "approved", reason: "Committee confirmed" }));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toMatchObject({ success: true, status: "approved" });
    expect(result.mosqueId).toMatch(/^mcm-mbd-[a-f0-9]{10}$/);
    expect(mocks.auth.setCustomUserClaims).toHaveBeenCalledWith("request-1", { role: "zimmedar", mosqueId: result.mosqueId });
    expect(mocks.transaction.set).toHaveBeenCalled();
  });

  it("denies a caller without the Super Admin claim", async () => {
    mocks.auth.getUser.mockResolvedValue({ uid: "admin-uid", disabled: false, emailVerified: true, customClaims: { role: "zimmedar" } });
    const response = await POST(post({ action: "review", requestId: "request-1", decision: "approved" }));
    expect(response.status).toBe(403);
    expect(mocks.auth.setCustomUserClaims).not.toHaveBeenCalled();
  });


  it("shows a pre-approval note on both the request and private profile", async () => {
    const response = await POST(post({ action: "message", requestId: "request-1", message: "Please confirm the committee contact." }));
    expect(response.status).toBe(200);
    expect(mocks.batch.set).toHaveBeenCalledWith(mocks.requestRef, expect.objectContaining({
      status: "pending",
      reviewNote: "Please confirm the committee contact.",
      lastMessageBy: "superAdmin",
    }), { merge: true });
    expect(mocks.batch.set).toHaveBeenCalledWith(mocks.profileRef, expect.objectContaining({
      reviewNote: "Please confirm the committee contact.",
      reviewStatus: "pending",
    }), { merge: true });
    expect(mocks.batch.commit).toHaveBeenCalled();
  });

  it("records an evidence request and its note for the applicant", async () => {
    const response = await POST(post({ action: "review", requestId: "request-1", decision: "evidence-requested", reason: "Confirm your committee role." }));
    expect(response.status).toBe(200);
    expect(mocks.transaction.set).toHaveBeenCalledWith(mocks.requestRef, expect.objectContaining({
      status: "evidence-requested",
      reviewNote: "Confirm your committee role.",
    }), { merge: true });
    expect(mocks.transaction.set).toHaveBeenCalledWith(mocks.profileRef, expect.objectContaining({
      reviewStatus: "evidence-requested",
      reviewNote: "Confirm your committee role.",
    }), { merge: true });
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
