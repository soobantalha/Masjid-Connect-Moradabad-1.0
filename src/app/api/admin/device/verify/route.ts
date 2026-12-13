import { getFirebaseAdminAuth, getFirebaseAdminDb } from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { adminDeviceChallengeSchema } from "@/lib/schemas";
import { trustAdminDeviceFromChallenge } from "@/lib/admin-device";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Completes the email-verification round-trip for a new Super Admin device. */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin device verification is not allowed." }, { status: 403 });
  }
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) {
    return jsonResponse({ error: "Server-side administrator verification is not configured." }, { status: 503 });
  }
  const body = await readJsonBody(request, adminDeviceChallengeSchema);
  if (!body.success) return body.response;
  try {
    const decoded = await auth.verifyIdToken(body.data.idToken, true);
    // A previously verified account is not a fresh second factor. Only a
    // Firebase email-link sign-in proves that this challenge was opened from
    // the administrator mailbox during the current login attempt.
    if (decoded.firebase?.sign_in_provider !== "emailLink") {
      return jsonResponse({
        error: "Open the secure sign-in link sent to your administrator email. A normal password sign-in cannot complete this step.",
      }, { status: 403 });
    }
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || !user.emailVerified || !user.email) {
      return jsonResponse({ error: "Open the verification email and verify this administrator account first." }, { status: 403 });
    }
    const trusted = await trustAdminDeviceFromChallenge(db, {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      challenge: body.data.challenge,
      deviceId: body.data.deviceId,
    });
    if (!trusted) {
      return jsonResponse({ error: "This device-verification link is invalid or has expired. Sign in again to request a new email." }, { status: 403 });
    }
    return jsonResponse({ success: true, deviceId: trusted.deviceId });
  } catch {
    return jsonResponse({ error: "The device-verification link could not be validated." }, { status: 401 });
  }
}
