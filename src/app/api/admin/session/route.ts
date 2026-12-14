import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_DURATION_MS,
  getFirebaseAdminAuth,
  getFirebaseAdminConfigStatus,
  getFirebaseAdminDb,
} from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody, sessionCookieOptions } from "@/lib/http";
import { sessionRequestSchema } from "@/lib/schemas";
import { resolveAdminIdentity } from "@/lib/admin-access";
import { FieldValue } from "firebase-admin/firestore";
import { consumeAdminLoginChallenge, createAdminLoginChallenge, isAdminDeviceTrusted, reusableAdminLoginChallenge } from "@/lib/admin-device";
import { syncAdminTeamMemberDirect } from "@/lib/google-sheets";
import { verifyAdminPassword } from "@/lib/admin-password";
import { isFirebaseConfigured, missingFirebaseConfig } from "@/lib/env";
import { adminEmailVerificationRequired } from "@/lib/admin-email-verification";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const admin = getFirebaseAdminConfigStatus();
  return jsonResponse({
    configured: Boolean(getFirebaseAdminAuth()),
    adminEmailVerificationRequired: adminEmailVerificationRequired(),
    publicConfig: {
      configured: isFirebaseConfigured,
      missing: [...missingFirebaseConfig],
    },
    adminConfig: {
      configured: admin.configured,
      projectId: admin.projectId,
      credentialSource: admin.credentialSource,
      error: admin.error,
    },
  });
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
    if (user.disabled) {
      return jsonResponse({ error: "This administrator account is disabled." }, { status: 403 });
    }
    if (adminEmailVerificationRequired() && !user.emailVerified) {
      return jsonResponse({
        error: "Your administrator email is not verified yet. Send the account verification email, open it, then sign in again.",
        accountEmailVerificationRequired: true,
        email: user.email ?? "",
      }, { status: 403 });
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
      if (decoded.firebase?.sign_in_provider !== "password") {
        return jsonResponse({
          error: "Super Admin access requires the verified email-and-password sign-in method.",
          passwordSignInRequired: true,
        }, { status: 403 });
      }
      if (!body.data.deviceId) {
        return jsonResponse({
          error: "A device identifier is required for Super Admin sign-in.",
          deviceVerificationRequired: true,
        }, { status: 400 });
      }

      if (adminEmailVerificationRequired()) {
        if (!body.data.loginChallengeId) {
          // First login on a new browser/device requires mailbox proof. Once
          // verified, this browser is trusted and subsequent password sign-ins
          // do not consume Firebase email quota.
          const trusted = await isAdminDeviceTrusted(db, {
            uid: user.uid,
            deviceId: body.data.deviceId,
          });
          if (!trusted) {
            const email = user.email ?? identity.email;
            const reusable = body.data.pendingChallengeId
              ? await reusableAdminLoginChallenge(db, {
                  uid: user.uid,
                  email,
                  deviceId: body.data.deviceId,
                  challenge: body.data.pendingChallengeId,
                })
              : null;
            const challenge = reusable ?? await createAdminLoginChallenge(db, {
              uid: user.uid,
              email,
              deviceId: body.data.deviceId,
            });
            return jsonResponse({
              error: reusable?.status === "verified"
                ? "Email already verified. Confirm your password to trust this device and open the secure workspace."
                : "Password accepted. Open the secure sign-in link sent to your administrator email to verify this new device.",
              deviceVerificationRequired: true,
              emailVerificationRequired: true,
              verificationId: challenge.verificationId,
              email: challenge.email,
              challengeStatus: reusable?.status ?? "pending",
              reusedPendingChallenge: Boolean(reusable),
            }, { status: 403 });
          }
        } else {
          // The password is verified again server-side after the email step.
          // The browser supplies it; the server never trusts a client boolean.
          const confirmation = body.data.confirmationPassword;
          if (!confirmation) {
            return jsonResponse({
              error: "Email verified. Enter your administrator password once more to trust this device and open the secure workspace.",
              passwordConfirmationRequired: true,
            }, { status: 403 });
          }
          const confirmed = await verifyAdminPassword(user.email ?? identity.email, confirmation, user.uid);
          if (!confirmed) {
            return jsonResponse({
              error: "The confirmation password did not match this administrator account.",
              passwordConfirmationRequired: true,
            }, { status: 403 });
          }
          const consumed = await consumeAdminLoginChallenge(db, {
            uid: user.uid,
            email: user.email ?? identity.email,
            deviceId: body.data.deviceId,
            challenge: body.data.loginChallengeId,
          });
          if (!consumed) {
            return jsonResponse({
              error: "This email-verification link is invalid, expired or already used. Start sign-in again to receive a fresh email.",
              deviceVerificationRequired: true,
              emailVerificationRequired: true,
              challengeExpired: true,
            }, { status: 403 });
          }
        }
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
      adminEmailVerificationRequired: adminEmailVerificationRequired(),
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
