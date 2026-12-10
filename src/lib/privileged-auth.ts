import "server-only";

import { cookies } from "next/headers";
import {
  ADMIN_SESSION_COOKIE,
  getFirebaseAdminAuth,
  getFirebaseAdminDb,
  ZIMMEDAR_SESSION_COOKIE,
} from "@/lib/firebase-admin";

export class AccessError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Verifies the current Super Admin session and returns the server context. */
export async function requireSuperAdminAccess() {
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) throw new AccessError("Server-side administrator verification is not configured.", 503);
  const session = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!session) throw new AccessError("Verified Super Admin access is required.", 403);
  try {
    const decoded = await auth.verifySessionCookie(session, true);
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || !user.emailVerified || user.customClaims?.role !== "superAdmin") {
      throw new AccessError("Verified Super Admin access is required.", 403);
    }
    return { uid: user.uid, auth, db };
  } catch (error) {
    if (error instanceof AccessError) throw error;
    throw new AccessError("Your Super Admin session has expired. Sign in again.", 401);
  }
}

/**
 * Verifies the HttpOnly Zimmedar session, current Auth claims and active private
 * profile. The returned mosqueId is server-derived and must be used for every
 * mosque-scoped write; client-provided mosque IDs are ignored.
 */
export async function requireActiveZimmedarAccess() {
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) throw new AccessError("Server-side Zimmedar verification is not configured.", 503);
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
      throw new AccessError("Verified Zimmedar access is required.", 403);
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
      throw new AccessError("This Zimmedar account is not active for the assigned mosque.", 403);
    }
    if (!mosqueSnap.exists || mosque?.zimmedarId !== user.uid) {
      throw new AccessError("This mosque is not assigned to the signed-in Zimmedar.", 403);
    }
    return { uid: user.uid, mosqueId, profile, mosque, auth, db };
  } catch (error) {
    if (error instanceof AccessError) throw error;
    throw new AccessError("Your Zimmedar session has expired. Sign in again.", 401);
  }
}
