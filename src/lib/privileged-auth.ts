import "server-only";

import { cookies } from "next/headers";
import {
  ADMIN_SESSION_COOKIE,
  getFirebaseAdminAuth,
  getFirebaseAdminDb,
  ZIMMEDAR_SESSION_COOKIE,
} from "@/lib/firebase-admin";
import { hasAdminPermission, resolveAdminIdentity, type AdminIdentity } from "@/lib/admin-access";
import type { AdminPermission } from "@/lib/admin-permissions";
import { adminEmailVerificationRequired } from "@/lib/admin-email-verification";

export class AccessError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export interface AdminAccessContext extends AdminIdentity {
  auth: NonNullable<ReturnType<typeof getFirebaseAdminAuth>>;
  db: NonNullable<ReturnType<typeof getFirebaseAdminDb>>;
}

/** Verifies an active Super Admin or delegated admin-team session. */
export async function requireAdminAccess(permission?: AdminPermission): Promise<AdminAccessContext> {
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) throw new AccessError("Server-side administrator verification is not configured.", 503);
  const session = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!session) throw new AccessError("Verified administrator access is required.", 403);
  try {
    const decoded = await auth.verifySessionCookie(session, true);
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || (adminEmailVerificationRequired() && !user.emailVerified)) {
      throw new AccessError("Verified administrator access is required.", 403);
    }
    const identity = await resolveAdminIdentity(user, db);
    if (!identity) throw new AccessError("This account is not an active member of the admin team.", 403);
    if (permission && !hasAdminPermission(identity, permission)) {
      throw new AccessError("Your admin role does not include permission for this action.", 403);
    }
    return { ...identity, auth, db };
  } catch (error) {
    if (error instanceof AccessError) throw error;
    throw new AccessError("Your administrator session has expired. Sign in again.", 401);
  }
}

/** Verifies the owner-level Super Admin claim. Team members cannot call this. */
export async function requireSuperAdminAccess() {
  const actor = await requireAdminAccess();
  if (!actor.isSuperAdmin) throw new AccessError("Verified Super Admin access is required.", 403);
  return actor;
}

/**
 * Verifies the HttpOnly Mosque Manager session, current Auth claims and active private
 * profile. The returned mosqueId is server-derived and must be used for every
 * mosque-scoped write; client-provided mosque IDs are ignored.
 */
export async function requireActiveZimmedarAccess() {
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) throw new AccessError("Server-side Mosque Manager verification is not configured.", 503);
  const session = (await cookies()).get(ZIMMEDAR_SESSION_COOKIE)?.value;
  if (!session) throw new AccessError("Sign in again before publishing mosque updates.", 401);
  try {
    const decoded = await auth.verifySessionCookie(session, true);
    const user = await auth.getUser(decoded.uid);
    const mosqueId = user.customClaims?.mosqueId;
    if (
      user.disabled ||
      !user.emailVerified ||
      user.customClaims?.role !== "zimmedar" ||
      typeof mosqueId !== "string"
    ) {
      throw new AccessError("Verified Mosque Manager access is required.", 403);
    }
    const [profileSnap, mosqueSnap] = await Promise.all([
      db.collection("users").doc(user.uid).get(),
      db.collection("mosques").doc(mosqueId).get(),
    ]);
    const profile = profileSnap.data();
    const mosque = mosqueSnap.data();
    if (
      !profileSnap.exists ||
      profile?.status !== "active" ||
      profile?.role !== "zimmedar" ||
      profile?.emailVerified !== true ||
      profile?.mosqueId !== mosqueId
    ) {
      throw new AccessError("This Mosque Manager account is not active for the assigned mosque.", 403);
    }
    if (!mosqueSnap.exists || mosque?.zimmedarId !== user.uid) {
      throw new AccessError("This mosque is not assigned to the signed-in Mosque Manager.", 403);
    }
    return { uid: user.uid, mosqueId, profile, mosque, auth, db };
  } catch (error) {
    if (error instanceof AccessError) throw error;
    throw new AccessError("Your Mosque Manager session has expired. Sign in again.", 401);
  }
}
