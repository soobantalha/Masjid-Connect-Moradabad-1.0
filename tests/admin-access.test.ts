// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const get = vi.fn();
  const db = {
    collection: vi.fn(() => ({
      where: vi.fn(() => ({
        limit: vi.fn(() => ({ get })),
      })),
    })),
  };
  return { db, get };
});

import { resolveAdminIdentity } from "@/lib/admin-access";

const user = {
  uid: "team-uid",
  email: "Member@Example.com",
  displayName: "Team Member",
  customClaims: {},
} as any;

describe("delegated admin access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ docs: [] });
  });

  it("gives the owner Super Admin full permissions", async () => {
    const identity = await resolveAdminIdentity({
      ...user,
      customClaims: { role: "superAdmin" },
    } as any, mocks.db as any);
    expect(identity).toMatchObject({ isSuperAdmin: true, role: "super_admin", email: "member@example.com" });
    expect(identity?.permissions).toContain("manage_sheets");
    expect(mocks.db.collection).not.toHaveBeenCalled();
  });

  it("loads active team permissions by verified email", async () => {
    mocks.get.mockResolvedValue({
      docs: [{
        id: "member@example.com",
        data: () => ({
          displayName: "Verifier",
          status: "active",
          role: "verifier",
          permissions: ["verify_mosques", "invalid_permission"],
        }),
      }],
    });
    const identity = await resolveAdminIdentity(user, mocks.db as any);
    expect(identity).toMatchObject({
      isSuperAdmin: false,
      role: "verifier",
      permissions: ["verify_mosques"],
      teamMemberId: "member@example.com",
    });
  });

  it("denies suspended team members and a different bound account", async () => {
    mocks.get.mockResolvedValueOnce({
      docs: [{ id: "member@example.com", data: () => ({ status: "suspended", role: "editor", permissions: [] }) }],
    });
    expect(await resolveAdminIdentity(user, mocks.db as any)).toBeNull();

    mocks.get.mockResolvedValueOnce({
      docs: [{ id: "member@example.com", data: () => ({ status: "active", uid: "another-uid", role: "editor", permissions: [] }) }],
    });
    expect(await resolveAdminIdentity(user, mocks.db as any)).toBeNull();
  });
});