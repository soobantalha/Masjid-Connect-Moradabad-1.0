import "server-only";

import type { UserRecord } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import {
  ADMIN_PERMISSION_DEFINITIONS,
  normalizeAdminPermissions,
  type AdminPermission,
  type AdminRole,
} from "@/lib/admin-permissions";

export interface AdminIdentity {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermission[];
  isSuperAdmin: boolean;
  teamMemberId?: string;
}

export async function resolveAdminIdentity(
  user: UserRecord,
  db: Firestore,
): Promise<AdminIdentity | null> {
  const email = user.email?.trim().toLowerCase() ?? "";
  if (user.customClaims?.role === "superAdmin") {
    return {
      uid: user.uid,
      email,
      displayName: user.displayName || email || "Super Admin",
      role: "super_admin",
      permissions: ADMIN_PERMISSION_DEFINITIONS.map((item) => item.id),
      isSuperAdmin: true,
    };
  }
  if (!email) return null;

  const snapshot = await db
    .collection("admin_team_members")
    .where("emailLower", "==", email)
    .limit(1)
    .get();
  const member = snapshot.docs[0];
  if (!member) return null;
  const data = member.data();
  if (data.status !== "active") return null;
  if (typeof data.uid === "string" && data.uid && data.uid !== user.uid) return null;

  return {
    uid: user.uid,
    email,
    displayName: typeof data.displayName === "string" && data.displayName.trim()
      ? data.displayName
      : user.displayName || email,
    role: ["verifier", "editor", "analyst", "custom"].includes(String(data.role))
      ? data.role as AdminRole
      : "custom",
    permissions: normalizeAdminPermissions(data.permissions),
    isSuperAdmin: false,
    teamMemberId: member.id,
  };
}

export function hasAdminPermission(identity: AdminIdentity, permission: AdminPermission) {
  return identity.isSuperAdmin || identity.permissions.includes(permission);
}