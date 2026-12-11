import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_DURATION_MS,
  getFirebaseAdminAuth,
  getFirebaseAdminDb,
} from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody, sessionCookieOptions } from "@/lib/http";
import { sessionRequestSchema } from "@/lib/schemas";
import { resolveAdminIdentity } from "@/lib/admin-access";
import { FieldValue } from "firebase-admin/firestore";
import { checkAdminDevice } from "@/lib/admin-device";
import { syncAdminTeamMemberDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return jsonResponse({ configured: Boolean(getFirebaseAdminAuth()) });
}

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin session requests are not allowed." }, { status: 403 });
  }
  const auth = getFirebaseAdminAuth();
  if (!auth) {
    return jsonResponse(
      { error: "Server-side administrator verification is not configured." },
      { status: 503 },
    );
  }

  const body = await readJsonBody(request, sessionRequestSchema);
  if (!body.success) return body.response;

  try {
    const decoded = await auth.verifyIdToken(body.data.idToken, true);
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || !user.emailVerified) {
      return jsonResponse({ error: "A verified, active administrator email is required." }, { status: 403 });
    }
    const db = getFirebaseAdminDb();
    if (!db) return jsonResponse({ error: "Server-side administrator verification is not configured." }, { status: 503 });
    const identity = await resolveAdminIdentity(user, db);
    if (!identity) {
      return jsonResponse(
        { error: "Access denied. Ask the Super Admin to add this verified email to the admin team." },
        { status: 403 },
      );
    }
    if (identity.isSuperAdmin) {
      if (!body.data.deviceId) {
        return jsonResponse({
          error: "A device identifier is required for Super Admin sign-in.",
          deviceVerificationRequired: true,
        }, { status: 400 });
      }
      const device = await checkAdminDevice(db, {
        uid: user.uid,
        email: user.email ?? identity.email,
        deviceId: body.data.deviceId,
      });
      if (!device.trusted) {
        return jsonResponse({
          error: "This is a new Super Admin device. We sent a verification email to your administrator address. Open it on this device before continuing.",
          deviceVerificationRequired: true,
          verificationId: device.verificationId,
          email: device.email,
        }, { status: 403 });
      }
    }

    const sessionCookie = await auth.createSessionCookie(body.data.idToken, {
      expiresIn: ADMIN_SESSION_DURATION_MS,
    });
    // Record successful team sign-ins (after all device checks) and mirror the
    // updated access row immediately; no manual Sheets export is required.
    if (identity.teamMemberId) {
      await db.collection("admin_team_members").doc(identity.teamMemberId).set({
        uid: user.uid,
        lastLoginAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await syncAdminTeamMemberDirect(identity.teamMemberId);
    }

    const response = jsonResponse({
      success: true,
      uid: user.uid,
      email: user.email ?? "",
      role: identity.role,
      permissions: identity.permissions,
      isSuperAdmin: identity.isSuperAdmin,
    });
    response.cookies.set(
      ADMIN_SESSION_COOKIE,
      sessionCookie,
      sessionCookieOptions(ADMIN_SESSION_DURATION_MS / 1000),
    );
    return response;
  } catch {
    return jsonResponse(
      { error: "The administrator session could not be verified." },
      { status: 401 },
    );
  }
}

export async function DELETE() {
  const response = jsonResponse({ success: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}
