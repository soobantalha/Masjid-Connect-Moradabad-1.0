import { getFirebaseAdminAuth, getFirebaseAdminDb } from "@/lib/firebase-admin";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import { adminEmailLinkVerificationSchema } from "@/lib/schemas";
import { trustAdminDeviceFromChallenge } from "@/lib/admin-device";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function exchangeErrorMessage(code: string) {
  if (/INVALID_OOB_CODE|EXPIRED_OOB_CODE/.test(code)) {
    return "This email link is invalid, expired or has already been used. Return to admin sign-in and request a fresh email.";
  }
  if (/INVALID_EMAIL|MISSING_EMAIL/.test(code)) {
    return "Enter the exact administrator email address that received this link.";
  }
  if (/USER_DISABLED/.test(code)) return "This administrator account is disabled.";
  if (/OPERATION_NOT_ALLOWED/.test(code)) {
    return "Email-link sign-in is not enabled in Firebase Authentication.";
  }
  if (/TOO_MANY_ATTEMPTS/.test(code)) {
    return "Too many email-link attempts. Wait a while before requesting a fresh email.";
  }
  if (/API_KEY|API key/.test(code)) {
    return "Firebase rejected the web API key. Check NEXT_PUBLIC_FIREBASE_API_KEY.";
  }
  return "Firebase could not validate this email link. Request a fresh email and try again.";
}

/**
 * Exchanges the one-time code from the email link on the server and uses the
 * resulting Firebase emailLink ID token to verify this login challenge.
 *
 * This is deliberately independent of the browser's current Firebase user.
 * A password session left open in another tab can otherwise supply a valid
 * ID token with the wrong provider and strand the administrator in a loop.
 */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin email verification is not allowed." }, { status: 403 });
  }
  const auth = getFirebaseAdminAuth();
  const db = getFirebaseAdminDb();
  if (!auth || !db) {
    return jsonResponse({ error: "Server-side administrator verification is not configured." }, { status: 503 });
  }
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) {
    return jsonResponse({ error: "Firebase web authentication is not configured." }, { status: 503 });
  }
  const body = await readJsonBody(request, adminEmailLinkVerificationSchema);
  if (!body.success) return body.response;

  try {
    const exchange = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithEmailLink?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: body.data.email, oobCode: body.data.oobCode }),
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      },
    );
    const result = await exchange.json().catch(() => ({})) as {
      idToken?: string;
      error?: { message?: string };
    };
    if (!exchange.ok || !result.idToken) {
      return jsonResponse(
        { error: exchangeErrorMessage(result.error?.message ?? "") },
        { status: 403 },
      );
    }

    const decoded = await auth.verifyIdToken(result.idToken, true);
    if (decoded.firebase?.sign_in_provider !== "emailLink") {
      return jsonResponse({
        error: "Firebase did not return an email-link sign-in. Request a fresh email and open the newest link.",
      }, { status: 403 });
    }
    const user = await auth.getUser(decoded.uid);
    if (user.disabled || !user.emailVerified || !user.email) {
      return jsonResponse({
        error: "Open the verification email and verify this administrator account first.",
      }, { status: 403 });
    }
    if (user.email.trim().toLowerCase() !== body.data.email.trim().toLowerCase()) {
      return jsonResponse({ error: "The email address does not match this sign-in link." }, { status: 403 });
    }
    const trusted = await trustAdminDeviceFromChallenge(db, {
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      challenge: body.data.challenge,
      deviceId: body.data.deviceId,
    });
    if (!trusted) {
      return jsonResponse({
        error: "This email-link sign-in does not match the pending challenge, or the challenge has expired. Return to admin sign-in and request a fresh email.",
      }, { status: 403 });
    }
    return jsonResponse({ success: true, email: user.email });
  } catch {
    return jsonResponse({
      error: "The email link could not be validated. Request a fresh email and try again.",
    }, { status: 401 });
  }
}
