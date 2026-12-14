// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  verifySessionCookie: vi.fn(),
  getUser: vi.fn(),
  resolveAdminIdentity: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => ({ value: "valid-session-cookie" }),
  }),
}));

vi.mock("@/lib/firebase-admin", () => ({
  ADMIN_SESSION_COOKIE: "mcm_admin_session",
  ZIMMEDAR_SESSION_COOKIE: "mcm_zimmedar_session",
  getFirebaseAdminAuth: () => ({
    verifySessionCookie: mocks.verifySessionCookie,
    getUser: mocks.getUser,
  }),
  getFirebaseAdminDb: () => ({}),
}));

vi.mock("@/lib/admin-access", () => ({
  resolveAdminIdentity: mocks.resolveAdminIdentity,
  hasAdminPermission: () => true,
}));

vi.mock("@/lib/admin-email-verification", () => ({
  adminEmailVerificationRequired: () => process.env.ADMIN_EMAIL_VERIFICATION_REQUIRED === "true",
}));

import { requireAdminAccess } from "@/lib/privileged-auth";

describe("temporary admin email-verification switch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verifySessionCookie.mockResolvedValue({ uid: "admin1" });
    mocks.getUser.mockResolvedValue({
      uid: "admin1",
      disabled: false,
      emailVerified: false,
    });
    mocks.resolveAdminIdentity.mockResolvedValue({
      uid: "admin1",
      email: "admin@example.com",
      displayName: "Super Admin",
      role: "super_admin",
      permissions: [],
      isSuperAdmin: true,
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("allows an owner password session without mailbox verification while disabled", async () => {
    vi.stubEnv("ADMIN_EMAIL_VERIFICATION_REQUIRED", "false");
    await expect(requireAdminAccess()).resolves.toMatchObject({
      uid: "admin1",
      isSuperAdmin: true,
    });
    expect(mocks.resolveAdminIdentity).toHaveBeenCalled();
  });

  it("restores the account email-verification gate when enabled", async () => {
    vi.stubEnv("ADMIN_EMAIL_VERIFICATION_REQUIRED", "true");
    await expect(requireAdminAccess()).rejects.toMatchObject({ status: 403 });
    expect(mocks.resolveAdminIdentity).not.toHaveBeenCalled();
  });
});
