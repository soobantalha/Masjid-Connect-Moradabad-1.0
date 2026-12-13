// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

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

import { POST } from "@/app/api/admin/device/verify/route";

function request() {
  return new Request("https://example.test/api/admin/device/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      idToken: "email-link-id-token-1234567890",
      challenge: "a".repeat(48),
      deviceId: "test-device-0000000000000000",
    }),
  });
}

describe("Super Admin fresh email-link verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    mocks.trustAdminDeviceFromChallenge.mockResolvedValue({ deviceId: "device" });
  });

  it("rejects a normal password token as proof of mailbox access", async () => {
    mocks.verifyIdToken.mockResolvedValue({
      uid: "admin1",
      firebase: { sign_in_provider: "password" },
    });
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(mocks.trustAdminDeviceFromChallenge).not.toHaveBeenCalled();
  });

  it("accepts only a fresh email-link sign-in for the matching verified account", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(mocks.trustAdminDeviceFromChallenge).toHaveBeenCalledWith(expect.anything(), {
      uid: "admin1",
      email: "admin@example.com",
      emailVerified: true,
      challenge: "a".repeat(48),
      deviceId: "test-device-0000000000000000",
    });
  });

  it("fails closed when the email challenge is invalid or belongs elsewhere", async () => {
    mocks.trustAdminDeviceFromChallenge.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(403);
  });
});
