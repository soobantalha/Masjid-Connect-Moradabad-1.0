// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const requestRef: any = {
    get: vi.fn(),
    collection: vi.fn(),
  };
  const profileRef: any = {
    get: vi.fn(),
    set: vi.fn(async () => undefined),
  };
  const messageDoc = { id: "message-1" };
  const messageCollection = {
    doc: vi.fn(() => messageDoc),
    orderBy: vi.fn(() => ({ limit: vi.fn(() => ({ get: vi.fn(async () => ({ docs: [] })) })) })),
  };
  requestRef.collection.mockReturnValue(messageCollection);
  const db = {
    collection: vi.fn((name: string) => ({
      doc: vi.fn(() => name === "users" ? profileRef : requestRef),
    })),
    batch: vi.fn(() => ({ set: vi.fn(), commit: vi.fn(async () => undefined) })),
  };
  const auth = {
    verifyIdToken: vi.fn(async () => ({ uid: "owner-uid" })),
    getUser: vi.fn(async () => ({ uid: "owner-uid", email: "zimmedar@example.com", disabled: false, emailVerified: true })),
  };
  return { auth, db, requestRef, profileRef, messageCollection };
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
}));
vi.mock("@/lib/google-sheets", () => sheets);

import { POST } from "@/app/api/zimmedar/review-thread/route";

const token = "a".repeat(30);
function post(body: unknown) {
  return new Request("https://mcm.example/api/zimmedar/review-thread", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://mcm.example", Host: "mcm.example" },
    body: JSON.stringify(body),
  });
}

describe("Zimmedar review conversation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requestRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ ownerUid: "owner-uid", status: "evidence-requested", reviewNote: "Confirm your committee role." }),
    });
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ status: "pending", role: "zimmedar" }),
    });
  });

  it("returns only the signed-in applicant's request thread and review note", async () => {
    const response = await POST(post({ action: "get", idToken: token }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "evidence-requested", reviewNote: "Confirm your committee role." });
    expect(mocks.db.collection).toHaveBeenCalledWith("zimmedar_requests");
    expect(mocks.requestRef.collection).toHaveBeenCalledWith("messages");
  });

  it("creates a missing pre-approval profile from the owned request", async () => {
    mocks.profileRef.get.mockResolvedValue({ exists: false, data: () => undefined });
    const response = await POST(post({ action: "get", idToken: token }));
    expect(response.status).toBe(200);
    expect(mocks.profileRef.set).toHaveBeenCalledWith(expect.objectContaining({
      role: "zimmedar",
      status: "pending",
      emailVerified: true,
    }), { merge: true });
  });

  it("stores a reply and returns the request to the review queue", async () => {
    const batch = { set: vi.fn(), commit: vi.fn(async () => undefined) };
    mocks.db.batch.mockReturnValue(batch);
    const response = await POST(post({ action: "reply", idToken: token, message: "The committee secretary confirmed my role." }));
    expect(response.status).toBe(200);
    expect(batch.set).toHaveBeenCalledWith(mocks.requestRef, expect.objectContaining({ status: "pending", lastMessageBy: "zimmedar" }), { merge: true });
    expect(batch.set).toHaveBeenCalledWith(mocks.profileRef, expect.objectContaining({ reviewStatus: "pending" }), { merge: true });
    expect(batch.commit).toHaveBeenCalled();
    expect(sheets.syncZimmedarRequestDirect).toHaveBeenCalledWith("owner-uid");
  });

  it("does not let a rejected applicant reopen a final decision", async () => {
    mocks.requestRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ ownerUid: "owner-uid", status: "rejected", reviewNote: "Authority not confirmed." }),
    });
    const batch = { set: vi.fn(), commit: vi.fn(async () => undefined) };
    mocks.db.batch.mockReturnValue(batch);
    const response = await POST(post({ action: "reply", idToken: token, message: "Please reopen my request." }));
    expect(response.status).toBe(409);
    expect(batch.commit).not.toHaveBeenCalled();
  });
});
