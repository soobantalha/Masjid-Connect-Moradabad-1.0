// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  verifySessionCookie: vi.fn(),
  getUser: vi.fn(),
  createSessionCookie: vi.fn(),
  userGet: vi.fn(),
  mosqueGet: vi.fn(),
  collection: vi.fn(),
  checkAdminDevice: vi.fn(),
  createAdminLoginChallenge: vi.fn(),
  isAdminDeviceTrusted: vi.fn(),
  reusableAdminLoginChallenge: vi.fn(),
  consumeAdminLoginChallenge: vi.fn(),
  verifyAdminPassword: vi.fn(),
  adminConfigured: true,
  dbConfigured: true,
}));

vi.mock("@/lib/firebase-admin", () => ({
  ADMIN_SESSION_COOKIE: "mcm_admin_session",
  ADMIN_SESSION_DURATION_MS: 8 * 60 * 60 * 1000,
  ZIMMEDAR_SESSION_COOKIE: "mcm_zimmedar_session",
  ZIMMEDAR_SESSION_DURATION_MS: 12 * 60 * 60 * 1000,
  getFirebaseAdminAuth: () => mocks.adminConfigured ? ({
    verifyIdToken: mocks.verifyIdToken,
    verifySessionCookie: mocks.verifySessionCookie,
    getUser: mocks.getUser,
    createSessionCookie: mocks.createSessionCookie,
  }) : null,
  getFirebaseAdminDb: () => mocks.dbConfigured ? ({ collection: mocks.collection }) : null,
}));

vi.mock("@/lib/admin-device", () => ({
  checkAdminDevice: mocks.checkAdminDevice,
  createAdminLoginChallenge: mocks.createAdminLoginChallenge,
  isAdminDeviceTrusted: mocks.isAdminDeviceTrusted,
  reusableAdminLoginChallenge: mocks.reusableAdminLoginChallenge,
  consumeAdminLoginChallenge: mocks.consumeAdminLoginChallenge,
}));

vi.mock("@/lib/admin-password", () => ({
  verifyAdminPassword: mocks.verifyAdminPassword,
}));

import { POST as adminSessionPOST, DELETE as adminSessionDELETE } from "@/app/api/admin/session/route";
import { POST as zimmedarSessionPOST, DELETE as zimmedarSessionDELETE } from "@/app/api/zimmedar/session/route";

function request(body: unknown) {
  return new Request("https://example.test/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const approvedProfile = {
  displayName: "Test Zimmedar",
  email: "zimmedar@example.com",
  emailVerified: true,
  role: "zimmedar",
  status: "active",
  mosqueId: "mcm-mbd-test",
};

describe("server-side session security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ADMIN_EMAIL_VERIFICATION_REQUIRED", "true");
    mocks.adminConfigured = true;
    mocks.dbConfigured = true;
    mocks.verifyIdToken.mockResolvedValue({ uid: "u1", firebase: { sign_in_provider: "password" } });
    mocks.verifyAdminPassword.mockResolvedValue(true);
    mocks.createSessionCookie.mockResolvedValue("signed-session-cookie");
    mocks.collection.mockImplementation((name: string) => ({
      doc: () => ({ get: name === "mosques" ? mocks.mosqueGet : mocks.userGet }),
    }));
    mocks.mosqueGet.mockResolvedValue({ exists: true, data: () => ({ zimmedarId: "u1" }) });
    mocks.checkAdminDevice.mockResolvedValue({ trusted: true });
    mocks.createAdminLoginChallenge.mockResolvedValue({
      verificationId: "a".repeat(48),
      email: "admin@example.com",
    });
    mocks.isAdminDeviceTrusted.mockResolvedValue(false);
    mocks.reusableAdminLoginChallenge.mockResolvedValue(null);
    mocks.consumeAdminLoginChallenge.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails closed when the Admin SDK is not configured", async () => {
    mocks.adminConfigured = false;
    const response = await adminSessionPOST(request({ idToken: "test-id-token-1234567890" }));
    expect(response.status).toBe(503);
    expect(mocks.verifyIdToken).not.toHaveBeenCalled();
  });

  it("rejects a forged or expired ID token", async () => {
    mocks.verifyIdToken.mockRejectedValue(new Error("invalid token"));
    const response = await adminSessionPOST(request({ idToken: "forged-id-token-1234567890" }));
    expect(response.status).toBe(401);
    expect(mocks.createSessionCookie).not.toHaveBeenCalled();
  });

  it("denies a verified non-admin account", async () => {
    mocks.getUser.mockResolvedValue({ uid: "u1", disabled: false, emailVerified: true, customClaims: { role: "zimmedar", mosqueId: "mcm-mbd-test" } });
    const response = await adminSessionPOST(request({ idToken: "test-id-token-1234567890" }));
    expect(response.status).toBe(403);
    expect(mocks.createSessionCookie).not.toHaveBeenCalled();
  });

  it("returns an actionable account-verification step when the Super Admin email is not verified", async () => {
    mocks.getUser.mockResolvedValue({ uid: "u1", email: "admin@example.com", disabled: false, emailVerified: false, customClaims: { role: "superAdmin" } });
    const response = await adminSessionPOST(request({ idToken: "test-id-token-1234567890" }));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      accountEmailVerificationRequired: true,
      email: "admin@example.com",
    });
    expect(mocks.createAdminLoginChallenge).not.toHaveBeenCalled();
  });

  it("requires a fresh email verification before issuing a Super Admin cookie", async () => {
    mocks.getUser.mockResolvedValue({ uid: "admin1", email: "admin@example.com", disabled: false, emailVerified: true, customClaims: { role: "superAdmin" } });
    const response = await adminSessionPOST(request({
      idToken: "test-id-token-1234567890",
      deviceId: "test-device-0000000000000000",
    }));
    expect(response.status).toBe(403);
    expect(mocks.createAdminLoginChallenge).toHaveBeenCalledWith(expect.anything(), {
      uid: "admin1",
      email: "admin@example.com",
      deviceId: "test-device-0000000000000000",
    });
    expect(await response.json()).toMatchObject({
      deviceVerificationRequired: true,
      emailVerificationRequired: true,
      verificationId: "a".repeat(48),
    });
    expect(mocks.createSessionCookie).not.toHaveBeenCalled();
  });

  it("allows password-authenticated Super Admin sign-in while email verification is disabled", async () => {
    vi.stubEnv("ADMIN_EMAIL_VERIFICATION_REQUIRED", "false");
    mocks.getUser.mockResolvedValue({ uid: "admin1", email: "admin@example.com", disabled: false, emailVerified: false, customClaims: { role: "superAdmin" } });
    const response = await adminSessionPOST(request({
      idToken: "test-id-token-1234567890",
      deviceId: "test-device-0000000000000000",
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      isSuperAdmin: true,
      adminEmailVerificationRequired: false,
    });
    expect(mocks.createAdminLoginChallenge).not.toHaveBeenCalled();
    expect(mocks.consumeAdminLoginChallenge).not.toHaveBeenCalled();
    expect(mocks.createSessionCookie).toHaveBeenCalled();
  });

  it("skips email verification on a previously trusted device", async () => {
    mocks.getUser.mockResolvedValue({ uid: "admin1", email: "admin@example.com", disabled: false, emailVerified: true, customClaims: { role: "superAdmin" } });
    mocks.isAdminDeviceTrusted.mockResolvedValue(true);
    const response = await adminSessionPOST(request({
      idToken: "test-id-token-1234567890",
      deviceId: "test-device-0000000000000000",
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, isSuperAdmin: true });
    expect(mocks.isAdminDeviceTrusted).toHaveBeenCalledWith(expect.anything(), {
      uid: "admin1",
      deviceId: "test-device-0000000000000000",
    });
    expect(mocks.createAdminLoginChallenge).not.toHaveBeenCalled();
    expect(mocks.consumeAdminLoginChallenge).not.toHaveBeenCalled();
  });

  it("reuses a pending email challenge instead of sending another Firebase email", async () => {
    mocks.getUser.mockResolvedValue({ uid: "admin1", email: "admin@example.com", disabled: false, emailVerified: true, customClaims: { role: "superAdmin" } });
    mocks.reusableAdminLoginChallenge.mockResolvedValue({
      verificationId: "a".repeat(48),
      email: "admin@example.com",
      status: "pending",
    });
    const response = await adminSessionPOST(request({
      idToken: "test-id-token-1234567890",
      deviceId: "test-device-0000000000000000",
      pendingChallengeId: "a".repeat(48),
    }));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      verificationId: "a".repeat(48),
      reusedPendingChallenge: true,
      challengeStatus: "pending",
    });
    expect(mocks.reusableAdminLoginChallenge).toHaveBeenCalledWith(expect.anything(), {
      uid: "admin1",
      email: "admin@example.com",
      deviceId: "test-device-0000000000000000",
      challenge: "a".repeat(48),
    });
    expect(mocks.createAdminLoginChallenge).not.toHaveBeenCalled();
  });

  it("does not send another email after the pending challenge is verified", async () => {
    mocks.getUser.mockResolvedValue({ uid: "admin1", email: "admin@example.com", disabled: false, emailVerified: true, customClaims: { role: "superAdmin" } });
    mocks.reusableAdminLoginChallenge.mockResolvedValue({
      verificationId: "a".repeat(48),
      email: "admin@example.com",
      status: "verified",
    });
    const response = await adminSessionPOST(request({
      idToken: "test-id-token-1234567890",
      deviceId: "test-device-0000000000000000",
      pendingChallengeId: "a".repeat(48),
    }));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      verificationId: "a".repeat(48),
      challengeStatus: "verified",
    });
    expect(mocks.createAdminLoginChallenge).not.toHaveBeenCalled();
  });

  it("issues an HttpOnly admin cookie after password and consumed email verification", async () => {
    mocks.getUser.mockResolvedValue({ uid: "admin1", email: "admin@example.com", disabled: false, emailVerified: true, customClaims: { role: "superAdmin" } });
    const response = await adminSessionPOST(request({
      idToken: "test-id-token-1234567890",
      deviceId: "test-device-0000000000000000",
      loginChallengeId: "a".repeat(48),
      confirmationPassword: "correct horse battery staple",
    }));
    expect(response.status).toBe(200);
    expect(mocks.consumeAdminLoginChallenge).toHaveBeenCalledWith(expect.anything(), {
      uid: "admin1",
      email: "admin@example.com",
      deviceId: "test-device-0000000000000000",
      challenge: "a".repeat(48),
    });
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("mcm_admin_session=signed-session-cookie");
    expect(cookie.toLowerCase()).toContain("httponly");
    expect(cookie.toLowerCase()).toContain("samesite=lax");
  });

  it("requires the password confirmation factor before consuming the email challenge", async () => {
    mocks.getUser.mockResolvedValue({ uid: "admin1", email: "admin@example.com", disabled: false, emailVerified: true, customClaims: { role: "superAdmin" } });
    mocks.verifyAdminPassword.mockResolvedValue(false);
    const response = await adminSessionPOST(request({
      idToken: "test-id-token-1234567890",
      deviceId: "test-device-0000000000000000",
      loginChallengeId: "a".repeat(48),
      confirmationPassword: "wrong password",
    }));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ passwordConfirmationRequired: true });
    expect(mocks.verifyAdminPassword).toHaveBeenCalledWith(
      "admin@example.com",
      "wrong password",
      "admin1",
    );
    expect(mocks.consumeAdminLoginChallenge).not.toHaveBeenCalled();
    expect(mocks.createSessionCookie).not.toHaveBeenCalled();
  });

  it("rejects an expired or already-used email challenge", async () => {
    mocks.getUser.mockResolvedValue({ uid: "admin1", email: "admin@example.com", disabled: false, emailVerified: true, customClaims: { role: "superAdmin" } });
    mocks.consumeAdminLoginChallenge.mockResolvedValue(false);
    const response = await adminSessionPOST(request({
      idToken: "test-id-token-1234567890",
      deviceId: "test-device-0000000000000000",
      loginChallengeId: "b".repeat(48),
      confirmationPassword: "correct horse battery staple",
    }));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ challengeExpired: true });
    expect(mocks.createSessionCookie).not.toHaveBeenCalled();
  });

  it("denies a pending Zimmedar even when a custom claim exists", async () => {
    mocks.getUser.mockResolvedValue({ uid: "u1", disabled: false, emailVerified: true, customClaims: { role: "zimmedar", mosqueId: "mcm-mbd-test" } });
    mocks.userGet.mockResolvedValue({ exists: true, data: () => ({ ...approvedProfile, status: "pending" }) });
    const response = await zimmedarSessionPOST(request({ idToken: "test-id-token-1234567890" }));
    expect(response.status).toBe(403);
    expect(mocks.createSessionCookie).not.toHaveBeenCalled();
  });

  it("denies an active account whose claim and private mosque record differ", async () => {
    mocks.getUser.mockResolvedValue({ uid: "u1", disabled: false, emailVerified: true, customClaims: { role: "zimmedar", mosqueId: "mcm-mbd-other" } });
    mocks.userGet.mockResolvedValue({ exists: true, data: () => approvedProfile });
    const response = await zimmedarSessionPOST(request({ idToken: "test-id-token-1234567890" }));
    expect(response.status).toBe(403);
  });

  it("issues a Zimmedar session only after identity, claims and active database approval all match", async () => {
    mocks.getUser.mockResolvedValue({ uid: "u1", disabled: false, emailVerified: true, customClaims: { role: "zimmedar", mosqueId: "mcm-mbd-test" } });
    mocks.userGet.mockResolvedValue({ exists: true, data: () => approvedProfile });
    const response = await zimmedarSessionPOST(request({ idToken: "test-id-token-1234567890" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, profile: { mosqueId: "mcm-mbd-test", status: "active" } });
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("mcm_zimmedar_session=signed-session-cookie");
    expect(cookie.toLowerCase()).toContain("httponly");
  });

  it("clears both privileged session cookies on sign-out", async () => {
    const adminResponse = await adminSessionDELETE();
    const zimmedarResponse = await zimmedarSessionDELETE();
    expect(adminResponse.headers.get("set-cookie")).toContain("mcm_admin_session=");
    expect(adminResponse.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(zimmedarResponse.headers.get("set-cookie")).toContain("mcm_zimmedar_session=");
    expect(zimmedarResponse.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});
