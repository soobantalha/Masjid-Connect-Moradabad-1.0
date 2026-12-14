// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getUser: vi.fn(),
  trustAdminDeviceFromChallenge: vi.fn(),
}));

vi.mock("@/lib/firebase-admin", () => ({
  getFirebaseAdminAuth: () => ({
    verifyIdToken: mocks.verifyIdToken,
    getUser: mocks.getUser,
  }),
  getFirebaseAdminDb: () => ({}),
}));

vi.mock("@/lib/admin-device", () => ({
  trustAdminDeviceFromChallenge: mocks.trustAdminDeviceFromChallenge,
}));

import { POST } from "@/app/api/admin/device/verify-link/route";

const challenge = "a".repeat(48);
const deviceId = "test-device-0000000000000000";

function request(overrides: Record<string, unknown> = {}) {
  return new Request("https://example.test/api/admin/device/verify-link", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "admin@example.com",
      oobCode: "one-time-email-link-code",
      challenge,
      deviceId,
      ...overrides,
    }),
  });
}

describe("server-side email-link code verification", () => {
  const originalKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "test-web-api-key";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ idToken: "email-link-id-token" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
    mocks.verifyIdToken.mockResolvedValue({
      uid: "admin1",
      firebase: { sign_in_provider: "emailLink" },
    });
    mocks.getUser.mockResolvedValue({
      uid: "admin1",
      email: "admin@example.com",
      disabled: false,
      emailVerified: true,
    });
    mocks.trustAdminDeviceFromChallenge.mockResolvedValue({ deviceId });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalKey === undefined) delete process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    else process.env.NEXT_PUBLIC_FIREBASE_API_KEY = originalKey;
  });

  it("exchanges the one-time code and verifies the login challenge", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, email: "admin@example.com" });
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("accounts:signInWithEmailLink"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(mocks.trustAdminDeviceFromChallenge).toHaveBeenCalledWith(expect.anything(), {
      uid: "admin1",
      email: "admin@example.com",
      emailVerified: true,
      challenge,
      deviceId,
    });
  });

  it("rejects an invalid or already-used email-link code", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      error: { message: "INVALID_OOB_CODE" },
    }), { status: 400, headers: { "Content-Type": "application/json" } })));
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining("already been used") });
    expect(mocks.verifyIdToken).not.toHaveBeenCalled();
    expect(mocks.trustAdminDeviceFromChallenge).not.toHaveBeenCalled();
  });

  it("rejects a token that is not an email-link sign-in", async () => {
    mocks.verifyIdToken.mockResolvedValue({
      uid: "admin1",
      firebase: { sign_in_provider: "password" },
    });
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(mocks.trustAdminDeviceFromChallenge).not.toHaveBeenCalled();
  });

  it("rejects a challenge that does not belong to the email-link account", async () => {
    mocks.trustAdminDeviceFromChallenge.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining("does not match") });
  });
});
