// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const requestRef = { id: "owner-uid" };
  const profileRef = { id: "owner-uid" };
  const transaction = {
    get: vi.fn(),
    set: vi.fn(),
  };
  const db = {
    collection: vi.fn((name: string) => ({
      doc: vi.fn(() => name === "users" ? profileRef : requestRef),
    })),
    runTransaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  const auth = {
    verifyIdToken: vi.fn(async () => ({ uid: "owner-uid", firebase: { sign_in_provider: "google.com" } })),
    getUser: vi.fn(async () => ({
      uid: "owner-uid",
      email: "zimmedar@example.com",
      displayName: "Test Zimmedar",
      disabled: false,
      emailVerified: true,
    })),
  };
  return { auth, db, requestRef, profileRef, transaction };
});

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time" },
}));
vi.mock("@/lib/firebase-admin", () => ({
  getFirebaseAdminAuth: () => mocks.auth,
  getFirebaseAdminDb: () => mocks.db,
}));
const sheets = vi.hoisted(() => ({
  syncZimmedarRequestDirect: vi.fn(async () => true),
  syncZimmedarAccountDirect: vi.fn(async () => true),
}));
vi.mock("@/lib/google-sheets", () => sheets);

import { POST as register } from "@/app/api/zimmedar/registration/route";
import { POST as account } from "@/app/api/zimmedar/account/route";

const token = "a".repeat(30);
const registration = {
  idToken: token,
  fullName: "Test Zimmedar",
  mobile: "9876543210",
  mosqueName: "Test Masjid",
  mosqueAddress: "Test address, Moradabad",
  locality: "Katghar",
  applicantRole: "Committee secretary",
  position: "Committee secretary",
  imamName: "",
  mutawalliName: "",
  officialPhone: "",
};

function post(url: string, body: unknown) {
  return new Request(`https://mcm.example${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://mcm.example", Host: "mcm.example" },
    body: JSON.stringify(body),
  });
}

describe("server-side Zimmedar registration and account status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.verifyIdToken.mockResolvedValue({ uid: "owner-uid", firebase: { sign_in_provider: "google.com" } });
    mocks.auth.getUser.mockResolvedValue({
      uid: "owner-uid",
      email: "zimmedar@example.com",
      displayName: "Test Zimmedar",
      disabled: false,
      emailVerified: true,
    });
    mocks.transaction.get.mockImplementation(async (ref: unknown) => ref === mocks.requestRef
      ? { exists: false, data: () => undefined }
      : { exists: false, data: () => undefined });
  });

  it("creates the request and pre-approval profile atomically", async () => {
    const response = await register(post("/api/zimmedar/registration", registration));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, existing: false, status: "pending", sheetsSynced: true });
    expect(mocks.transaction.set).toHaveBeenCalledWith(mocks.requestRef, expect.objectContaining({
      ownerUid: "owner-uid",
      fullName: "Test Zimmedar",
      applicantRole: "Committee secretary",
      status: "pending",
      email: "zimmedar@example.com",
      emailVerified: true,
      imamName: null,
      mutawalliName: null,
    }));
    expect(mocks.transaction.set).toHaveBeenCalledWith(mocks.profileRef, expect.objectContaining({
      role: "zimmedar",
      status: "pending",
      emailVerified: true,
    }), { merge: true });
    expect(sheets.syncZimmedarRequestDirect).toHaveBeenCalledWith("owner-uid");
    expect(sheets.syncZimmedarAccountDirect).toHaveBeenCalledWith("owner-uid");
  });

  it("accepts registration when Imam and Mutawalli names are unavailable", async () => {
    const { imamName: _imamName, mutawalliName: _mutawalliName, position: _position, ...withoutLeadership } = registration;
    const response = await register(post("/api/zimmedar/registration", withoutLeadership));
    expect(response.status).toBe(200);
    expect(mocks.transaction.set).toHaveBeenCalledWith(mocks.requestRef, expect.objectContaining({
      applicantRole: "Committee secretary",
      imamName: null,
      mutawalliName: null,
    }));
  });

  it("does not overwrite an existing request", async () => {
    mocks.transaction.get.mockImplementation(async (ref: unknown) => ref === mocks.requestRef
      ? { exists: true, data: () => ({ status: "evidence-requested" }) }
      : { exists: true, data: () => ({ status: "pending", role: "zimmedar" }) });
    const response = await register(post("/api/zimmedar/registration", registration));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ existing: true, status: "evidence-requested" });
    expect(mocks.transaction.set).not.toHaveBeenCalled();
  });

  it("requires a verified email before registration", async () => {
    mocks.auth.getUser.mockResolvedValue({ uid: "owner-uid", email: "zimmedar@example.com", displayName: "Test Zimmedar", disabled: false, emailVerified: false });
    const response = await register(post("/api/zimmedar/registration", registration));
    expect(response.status).toBe(403);
    expect(mocks.db.runTransaction).not.toHaveBeenCalled();
  });

  it("rejects an invalid or expired applicant token", async () => {
    mocks.auth.verifyIdToken.mockRejectedValueOnce(new Error("expired"));
    const response = await register(post("/api/zimmedar/registration", registration));
    expect(response.status).toBe(401);
    expect(mocks.db.runTransaction).not.toHaveBeenCalled();
  });

  it("returns the applicant request note through the private account route", async () => {
    mocks.db.collection.mockImplementation(((name: string) => ({
      doc: vi.fn(() => name === "users"
        ? { get: vi.fn(async () => ({ exists: true, data: () => ({ status: "pending", role: "zimmedar" }) })) }
        : { get: vi.fn(async () => ({ exists: true, data: () => ({ status: "evidence-requested", reviewNote: "Confirm your role." }) })) }),
    })) as any);
    const response = await account(post("/api/zimmedar/account", { idToken: token }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      profile: { status: "pending" },
      request: { status: "evidence-requested", reviewNote: "Confirm your role." },
    });
  });
});
