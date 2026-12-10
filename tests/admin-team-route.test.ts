// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const memberGet = vi.fn();
  const memberSet = vi.fn();
  const memberDelete = vi.fn();
  const auditAdd = vi.fn();
  const revokeRefreshTokens = vi.fn();
  const db = {
    collection: vi.fn((name: string) => {
      if (name === "audit_logs") return { add: auditAdd };
      return { doc: vi.fn(() => ({ get: memberGet, set: memberSet, delete: memberDelete })) };
    }),
  };
  return { db, memberGet, memberSet, memberDelete, auditAdd, revokeRefreshTokens };
});

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time" },
}));
vi.mock("@/lib/privileged-auth", () => {
  class AccessError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  }
  return {
    AccessError,
    requireSuperAdminAccess: vi.fn(async () => ({
      uid: "owner-uid",
      auth: { revokeRefreshTokens: mocks.revokeRefreshTokens },
      db: mocks.db,
    })),
  };
});

import { POST } from "@/app/api/admin/team/route";

function post(body: unknown) {
  return new Request("https://mcm.example/api/admin/team", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://mcm.example", Host: "mcm.example" },
    body: JSON.stringify(body),
  });
}

describe("admin team access management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.memberGet.mockResolvedValue({ exists: false, data: () => undefined });
    mocks.memberSet.mockResolvedValue(undefined);
    mocks.memberDelete.mockResolvedValue(undefined);
    mocks.auditAdd.mockResolvedValue(undefined);
  });

  it("adds a verifier with the role preset and an audit record", async () => {
    const response = await POST(post({
      action: "save",
      displayName: "Ayesha Siddiqui",
      email: "Ayesha@Example.com",
      role: "verifier",
      permissions: [],
      status: "active",
    }));
    expect(response.status).toBe(200);
    expect(mocks.memberSet).toHaveBeenCalledWith(expect.objectContaining({
      emailLower: "ayesha@example.com",
      role: "verifier",
      permissions: ["verify_mosques", "view_reports"],
      status: "active",
    }), { merge: true });
    expect(mocks.auditAdd).toHaveBeenCalledWith(expect.objectContaining({ action: "admin_team.invited" }));
  });

  it("suspends a member and revokes their refresh tokens", async () => {
    mocks.memberGet.mockResolvedValue({
      exists: true,
      data: () => ({ status: "active", uid: "member-uid", displayName: "Team Member", emailLower: "member@example.com" }),
    });
    const response = await POST(post({ action: "setStatus", id: "member@example.com", status: "suspended" }));
    expect(response.status).toBe(200);
    expect(mocks.memberSet).toHaveBeenCalledWith(expect.objectContaining({ status: "suspended" }), { merge: true });
    expect(mocks.revokeRefreshTokens).toHaveBeenCalledWith("member-uid");
  });

  it("never accepts a Super Admin role for a delegated member", async () => {
    const response = await POST(post({
      action: "save",
      displayName: "Escalation Attempt",
      email: "person@example.com",
      role: "super_admin",
      permissions: ["manage_sheets"],
    }));
    expect(response.status).toBe(400);
    expect(mocks.memberSet).not.toHaveBeenCalled();
  });
});