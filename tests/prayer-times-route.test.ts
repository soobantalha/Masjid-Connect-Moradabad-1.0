// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const profileRef = { get: vi.fn() };
  const mosqueRef = { get: vi.fn() };
  const scheduleRef = { id: "mcm-mbd-test_2026-12-10" };
  const docRef = { id: "generated" };
  const transaction = { get: vi.fn(), set: vi.fn() };
  const db = {
    collection: vi.fn((name: string) => ({
      doc: vi.fn(() => {
        if (name === "users") return profileRef;
        if (name === "mosques") return mosqueRef;
        if (name === "prayer_times") return scheduleRef;
        return docRef;
      }),
    })),
    runTransaction: vi.fn(async (callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  const auth = {
    verifySessionCookie: vi.fn(async () => ({ uid: "zimmedar-uid" })),
    getUser: vi.fn(async () => ({
      uid: "zimmedar-uid",
      disabled: false,
      emailVerified: true,
      customClaims: { role: "zimmedar", mosqueId: "mcm-mbd-test" },
    })),
  };
  return { auth, db, profileRef, mosqueRef, scheduleRef, transaction };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "zimmedar-session" }) }),
}));
vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time" },
}));
vi.mock("@/lib/firebase-admin", () => ({
  ZIMMEDAR_SESSION_COOKIE: "mcm_zimmedar_session",
  getFirebaseAdminAuth: () => mocks.auth,
  getFirebaseAdminDb: () => mocks.db,
}));
const sheets = vi.hoisted(() => ({
  syncMosqueDirect: vi.fn(async () => true),
  recordManagerActivityDirect: vi.fn(async () => ({ row: 2 })),
}));
vi.mock("@/lib/google-sheets", () => sheets);

import { POST } from "@/app/api/zimmedar/prayer-times/route";

const prayer = (azaan: string, jamaat?: string) => ({ azaan, ...(jamaat ? { jamaat } : {}) });
const timings = {
  fajr: prayer("05:30", "05:45"),
  sunrise: prayer("06:50"),
  dhuhr: prayer("12:30", "13:15"),
  asr: prayer("16:45", "17:00"),
  maghrib: prayer("18:20", "18:25"),
  isha: prayer("19:45", "20:00"),
};

function post(body: unknown) {
  return new Request("https://mcm.example/api/zimmedar/prayer-times", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://mcm.example", Host: "mcm.example" },
    body: JSON.stringify(body),
  });
}

describe("server-side prayer-time publication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ status: "active", role: "zimmedar", emailVerified: true, mosqueId: "mcm-mbd-test" }),
    });
    mocks.mosqueRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ zimmedarId: "zimmedar-uid" }),
    });
    mocks.transaction.get.mockResolvedValue({ exists: false, data: () => undefined });
  });

  it("writes the assigned mosque schedule and audit log", async () => {
    const response = await POST(post({ timings }));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toMatchObject({ success: true, mosqueId: "mcm-mbd-test" });
    expect(mocks.transaction.set).toHaveBeenCalledWith(mocks.scheduleRef, expect.objectContaining({ mosqueId: "mcm-mbd-test", timings, source: "mosque-verified" }), { merge: true });
    // Schedule, prayer update log, canonical mosque timestamp and audit log.
    // The old redundant Sheets queue document is intentionally no longer written.
    expect(mocks.transaction.set).toHaveBeenCalledTimes(4);
    expect(sheets.syncMosqueDirect).toHaveBeenCalledWith("mcm-mbd-test");
    expect(sheets.recordManagerActivityDirect).toHaveBeenCalledWith(expect.objectContaining({
      mosqueId: "mcm-mbd-test",
      action: "prayer_times.updated",
    }));
  });

  it("returns 401 when the Zimmedar session has expired", async () => {
    mocks.auth.verifySessionCookie.mockRejectedValueOnce(new Error("expired"));
    const response = await POST(post({ timings }));
    expect(response.status).toBe(401);
    expect(mocks.db.runTransaction).not.toHaveBeenCalled();
  });

  it("rejects a profile assigned to another mosque", async () => {
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ status: "active", role: "zimmedar", emailVerified: true, mosqueId: "another-mosque" }),
    });
    const response = await POST(post({ timings }));
    expect(response.status).toBe(403);
    expect(mocks.db.runTransaction).not.toHaveBeenCalled();
  });
});
