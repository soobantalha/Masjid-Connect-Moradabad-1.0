# Super Admin security

## First-login / new-device email verification

`ADMIN_EMAIL_VERIFICATION_REQUIRED` is a **server-only** switch. The current package enables the new-device policy by default.

- `true` or missing: the first Super Admin login on a browser/device requires Firebase email/password authentication plus an email-link proof. After a successful password confirmation, that browser is recorded in `admin_trusted_devices`; subsequent sessions on the same browser skip email and use the verified password session.
- `false`: emergency password-only admin access. This does not disable role checks or sessions.

Trusted devices can be reviewed and revoked from **Admin → Firebase & storage → Trusted Super Admin devices**. Clearing browser storage creates a new device ID and requires email verification again. The switch does not apply to Mosque Manager verification.

When email verification is enabled, a new Super Admin device uses two independent factors:

1. Firebase email/password authentication.
2. A fresh Firebase email-link sign-in opened from the administrator mailbox.

A previously verified Firebase account is not enough for factor 2. The server accepts only an ID token whose `firebase.sign_in_provider` is `emailLink`, then binds a short-lived, single-use challenge to the verified account and email. The password is verified again on the server before an HttpOnly admin cookie is issued and the browser is trusted. A challenge expires after 30 minutes and cannot be replayed.

The email-link page now sends Firebase’s one-time `oobCode` to a same-origin server route, which exchanges it with Firebase Identity Toolkit and verifies the resulting `emailLink` ID token. This is deliberately independent of the browser’s current Firebase user: a password session left open in another tab can no longer supply the wrong provider and trap the administrator in a password/email loop.

## Required Firebase setup

1. In **Firebase Console → Authentication → Sign-in method**, enable **Email/Password** and enable **Email link (passwordless sign-in)** for the same provider.
2. In **Authentication → Settings → Authorized domains**, include the production website domain and the Vercel preview domain used for testing.
3. Create the owner Email/Password user and run the existing admin bootstrap so the account has the `superAdmin` custom claim.
4. Keep `NEXT_PUBLIC_FIREBASE_*` values configured on the website. No email-provider API key is required because Firebase sends the email-link message.
5. With email verification enabled, sign in at `/admin/login`, open the fresh email link, then enter the password again. The email link may be opened on another device; the original sign-in tab can also continue after the mailbox step.

If email verification is enabled and sign-in reports `auth/operation-not-allowed`, enable the Email link provider in Firebase and retry. Do not replace the email factor with a client-only “email verified” boolean or a reusable device flag.

## If the administrator email does not arrive

The second factor is a **secure email link**, not a numeric code. The browser sends it through the Firebase client SDK; the server does not have an email-provider integration. Check the following in order:

1. Confirm the owner's Firebase Authentication user exists and is not disabled. If its `emailVerified` value is false, use the new **Send account verification email** panel, verify the account, then sign in again.
2. In **Authentication → Sign-in method → Email/Password**, confirm both **Email/Password** and **Email link (passwordless sign-in)** are enabled.
3. In **Authentication → Settings → Authorized domains**, add the exact production domain. Also add each Vercel preview domain that will be used for testing. The email link returns to the origin that started sign-in.
4. Check spam/junk, mailbox filtering and Firebase Authentication email quota. Use **Resend verification email** after correcting a Firebase setting.
5. Check `NEXT_PUBLIC_FIREBASE_*` values in Vercel and redeploy after changes. A stale or missing `NEXT_PUBLIC_FIREBASE_API_KEY` or wrong auth domain prevents delivery. The server-side email-link code exchange also uses this web API key, so it must be valid for Identity Toolkit.
6. If the screen previously said **“A normal password sign-in cannot complete this step”**, open a **new** email link after redeploying. The browser now exchanges the link’s one-time code server-side, avoiding the stale password-session/provider conflict.

The login page now surfaces actionable Firebase configuration errors instead of silently leaving the administrator at a dead end. `Send account verification email` fixes the owner's unverified account; `Resend verification email` retries the separate new-device email-link challenge without creating a second challenge when one is still pending. Actual inbox delivery still requires the owner's Firebase project configuration and cannot be verified from source code alone.
