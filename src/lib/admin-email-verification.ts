import "server-only";

/**
 * The default policy is first-login / new-device email verification: once a
 * Super Admin proves the mailbox on a browser, that browser is trusted for
 * subsequent password sign-ins. Set ADMIN_EMAIL_VERIFICATION_REQUIRED=false
 * only for emergency access; true keeps the new-device email factor enabled.
 *
 * This switch is server-only and is intentionally not exposed to the browser.
 * It never disables Firebase password verification, role checks or sessions.
 */
export function adminEmailVerificationRequired() {
  return process.env.ADMIN_EMAIL_VERIFICATION_REQUIRED !== "false";
}
