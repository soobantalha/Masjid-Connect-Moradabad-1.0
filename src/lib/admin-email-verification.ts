import "server-only";

/**
 * Temporary owner-requested switch: admin email verification is disabled by
 * default so password-authenticated administrators are not blocked by the
 * Firebase email-link quota. Set ADMIN_EMAIL_VERIFICATION_REQUIRED=true on the
 * server to restore the email-link factor without a code change.
 *
 * This switch is server-only and is intentionally not exposed to the browser.
 * It never disables Firebase password verification, role checks or sessions.
 */
export function adminEmailVerificationRequired() {
  return process.env.ADMIN_EMAIL_VERIFICATION_REQUIRED === "true";
}
